/**
 * 联调冒烟：真实 HTTP + WebSocket 跑通
 *   建房 → 加入 → 准备 → 开局 → 快照 → 输入 → 观战 → 重连 → 结算 → 再来一局
 * 用法：node scripts/e2e-smoke.mjs [baseUrl]
 */

const BASE = process.argv[2] || process.env.BASE_URL || 'http://127.0.0.1:8080'
const WS_BASE = BASE.replace(/^http/, 'ws')

let passed = 0
const failures = []

function check(name, condition, detail = '') {
  if (condition) {
    passed++
    console.log(`  ✓ ${name}`)
  } else {
    failures.push(`${name}${detail ? ` :: ${detail}` : ''}`)
    console.error(`  ✗ ${name}${detail ? ` :: ${detail}` : ''}`)
  }
}

async function api(path, init) {
  const response = await fetch(`${BASE}${path}`, {
    ...init,
    headers: { 'Content-Type': 'application/json', ...(init?.headers || {}) }
  })
  const text = await response.text()
  let body = null
  try {
    body = text ? JSON.parse(text) : null
  } catch {
    body = text
  }
  return { status: response.status, body }
}

class Client {
  constructor(url) {
    this.queue = []
    this.waiters = []
    this.snapshots = []
    this.closed = false
    this.ws = new WebSocket(url)
    this.opened = new Promise((resolve, reject) => {
      this.ws.onopen = resolve
      this.ws.onerror = (event) => reject(new Error(`WS 连接失败: ${event.message || 'error'}`))
    })
    this.ws.onmessage = (event) => {
      let message
      try {
        message = JSON.parse(event.data)
      } catch {
        return
      }
      if (message.type === 'snapshot') this.snapshots.push(message.payload)
      const index = this.waiters.findIndex((w) => w.type === message.type)
      if (index >= 0) {
        const waiter = this.waiters.splice(index, 1)[0]
        clearTimeout(waiter.timer)
        waiter.resolve(message)
        return
      }
      this.queue.push(message)
    }
    this.ws.onclose = () => {
      this.closed = true
      for (const waiter of this.waiters.splice(0)) {
        clearTimeout(waiter.timer)
        waiter.reject(new Error(`连接已关闭，未收到 ${waiter.type}`))
      }
    }
  }

  wait(type, timeout = 6000) {
    const index = this.queue.findIndex((m) => m.type === type)
    if (index >= 0) return Promise.resolve(this.queue.splice(index, 1)[0])
    return new Promise((resolve, reject) => {
      const waiter = { type, resolve, reject }
      waiter.timer = setTimeout(() => {
        const i = this.waiters.indexOf(waiter)
        if (i >= 0) this.waiters.splice(i, 1)
        reject(new Error(`等待 ${type} 超时`))
      }, timeout)
      this.waiters.push(waiter)
    })
  }

  send(type, payload = {}) {
    this.ws.send(JSON.stringify({ type, payload, seq: Date.now() % 100000 }))
  }

  close() {
    try {
      this.ws.close()
    } catch {
      // ignore
    }
  }
}

async function waitEvent(client, predicate, timeout = 8000) {
  const deadline = Date.now() + timeout
  while (Date.now() < deadline) {
    const message = await client.wait('event', Math.max(500, deadline - Date.now()))
    if (predicate(message.payload)) return message
  }
  throw new Error('等待符合条件的事件超时')
}

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

async function waitRoomState(client, predicate, timeout = 4000) {
  const deadline = Date.now() + timeout
  while (Date.now() < deadline) {
    const message = await client.wait('roomState', Math.max(500, deadline - Date.now()))
    if (predicate(message.payload?.room)) return message
  }
  throw new Error('等待符合条件的 roomState 超时')
}

function flattenHead(snake) {
  return [snake.body[0], snake.body[1]]
}

async function main() {
  console.log(`\n[1] 健康检查 ${BASE}/api/health`)
  const health = await api('/api/health')
  check('健康检查返回 200', health.status === 200, `status=${health.status}`)
  check('status=ok', health.body?.status === 'ok', JSON.stringify(health.body))
  check('持久化默认关闭（未配置 MySQL）', health.body?.persist?.enabled === false, JSON.stringify(health.body?.persist))

  console.log('\n[2] 静态资源与 SPA 兜底')
  const index = await fetch(`${BASE}/`)
  const indexText = await index.text()
  check('首页返回 HTML', index.status === 200 && indexText.includes('<div id="app">'), `status=${index.status}`)
  const deepLink = await fetch(`${BASE}/room/123456`)
  const deepText = await deepLink.text()
  check('SPA 深链回退到 index.html', deepLink.status === 200 && deepText.includes('<div id="app">'))

  const assetMatch = indexText.match(/src="(\/assets\/[^"]+\.js)"/)
  if (assetMatch) {
    const asset = await fetch(`${BASE}${assetMatch[1]}`)
    const assetText = await asset.text()
    check('JS 产物可访问', asset.status === 200 && assetText.length > 1000, `status=${asset.status}`)
  } else {
    check('JS 产物可访问', false, 'index.html 中未找到打包产物（是否忘记 npm run build？）')
  }

  console.log('\n[3] 建房 / 加入 / 错误码')
  const created = await api('/api/rooms', {
    method: 'POST',
    body: JSON.stringify({ nickname: '房主', settings: { durationSec: 60 } })
  })
  check('建房 201', created.status === 201, `status=${created.status}`)
  const code = created.body?.code
  check('房号 6 位数字', /^\d{6}$/.test(code || ''), String(code))
  check('返回 playerToken', !!created.body?.playerToken)

  const joined = await api(`/api/rooms/${code}/join`, { method: 'POST', body: JSON.stringify({ nickname: '客人' }) })
  check('加入 200', joined.status === 200, `status=${joined.status}`)
  const guestToken = joined.body?.playerToken
  const guestId = joined.body?.playerId

  const dup = await api(`/api/rooms/${code}/join`, { method: 'POST', body: JSON.stringify({ nickname: '客人' }) })
  check('重名返回 NAME_TAKEN', dup.body?.code === 'NAME_TAKEN', JSON.stringify(dup.body))

  const missing = await api('/api/rooms/000000')
  check('不存在的房间 404', missing.status === 404 && missing.body?.code === 'ROOM_NOT_FOUND')

  const badName = await api('/api/rooms', { method: 'POST', body: JSON.stringify({ nickname: '   ' }) })
  check('空昵称 400 NAME_INVALID', badName.status === 400 && badName.body?.code === 'NAME_INVALID')

  console.log('\n[4] WebSocket 连接与准备')
  const host = new Client(`${WS_BASE}/ws?roomCode=${code}&token=${created.body.playerToken}`)
  await host.opened
  const guest = new Client(`${WS_BASE}/ws?roomCode=${code}&token=${guestToken}`)
  await guest.opened

  const hostRoom = await host.wait('roomState')
  check('连接后收到 roomState', hostRoom.payload?.room?.code === code)

  guest.send('ready', { ready: true })
  const readyState = await waitRoomState(host, (room) => room.players.some((p) => p.id === guestId && p.ready))
  check(
    '准备状态广播到房主',
    readyState.payload.room.players.some((p) => p.id === guestId && p.ready)
  )

  console.log('\n[5] 开局与快照')
  host.send('start')
  const start = await host.wait('gameStart')
  check('收到 gameStart', start.payload?.width === 60 && start.payload?.height === 40, JSON.stringify(start.payload))
  await guest.wait('gameStart')

  const firstSnapshot = await host.wait('snapshot')
  check('收到首帧快照', Array.isArray(firstSnapshot.payload?.snakes) && firstSnapshot.payload.snakes.length === 2)
  check('快照含实时分数', Array.isArray(firstSnapshot.payload?.scores) && firstSnapshot.payload.scores.length === 2)

  const headBefore = flattenHead(firstSnapshot.payload.snakes.find((s) => s.id === created.body.playerId))
  host.send('input', { dir: 'down', boost: false, seq: 1 })
  await sleep(1400)
  const laterSnapshot = host.snapshots[host.snapshots.length - 1]
  const headAfter = flattenHead(laterSnapshot.snakes.find((s) => s.id === created.body.playerId))
  check('蛇按输入移动', headBefore[0] !== headAfter[0] || headBefore[1] !== headAfter[1], `${headBefore} → ${headAfter}`)

  const rateStart = host.snapshots.length
  await sleep(1000)
  const rate = host.snapshots.length - rateStart
  check('快照频率约 20Hz', rate >= 15 && rate <= 25, `1s 收到 ${rate} 帧`)

  console.log('\n[5.1] 撞墙死亡 → 3 秒复活')
  host.send('input', { dir: 'up', boost: false, seq: 2 })
  const death = await waitEvent(host, (e) => e.kind === 'death' && e.playerId === created.body.playerId, 10000)
  check('撞墙触发死亡事件', !!death)
  const respawn = await waitEvent(host, (e) => e.kind === 'respawn' && e.playerId === created.body.playerId, 8000)
  check('3 秒后自动复活', !!respawn)

  console.log('\n[6] 观战连接（只读）')
  const spectator = new Client(`${WS_BASE}/ws?roomCode=${code}&spectate=1`)
  await spectator.opened
  const spectateState = await spectator.wait('roomState')
  check('观战可收到房间态', spectateState.payload?.room?.state === 'PLAYING')
  await spectator.wait('snapshot')
  spectator.send('input', { dir: 'up', boost: false, seq: 1 })
  const spectateError = await spectator.wait('error')
  check('观战发送指令被拒绝', spectateError.payload?.code === 'INVALID_STATE', JSON.stringify(spectateError.payload))

  console.log('\n[7] 断线重连')
  guest.close()
  await sleep(300)
  const guestBack = new Client(`${WS_BASE}/ws?roomCode=${code}&token=${guestToken}`)
  await guestBack.opened
  const restored = await guestBack.wait('roomState')
  const restoredPlayer = restored.payload.room.players.find((p) => p.id === guestId)
  check('重连后仍在原房间', !!restoredPlayer)
  check('重连后恢复在线', restoredPlayer?.connected === true)
  const resumeStart = await guestBack.wait('gameStart')
  check('重连补发 gameStart', resumeStart.payload?.width === 60)

  console.log('\n[8] 顶号')
  const guestTwin = new Client(`${WS_BASE}/ws?roomCode=${code}&token=${guestToken}`)
  await guestTwin.opened
  const replaced = await guestBack.wait('error', 4000)
  check('旧连接收到 SESSION_REPLACED', replaced.payload?.code === 'SESSION_REPLACED', JSON.stringify(replaced.payload))
  guestTwin.close()

  console.log('\n[9] 结算与再来一局')
  host.send('endGame')
  const gameOver = await host.wait('gameOver', 6000)
  check('收到 gameOver', gameOver.payload?.reason === 'HOST_END', JSON.stringify(gameOver.payload?.reason))
  check('排名包含 2 人', gameOver.payload?.ranked?.length === 2)
  check('名次从 1 开始', gameOver.payload?.ranked?.[0]?.rank === 1)

  const perf = await api('/api/health')
  check('tick P95 在 2ms 预算内', perf.body?.tickP95Ms <= 2, `${perf.body?.tickP95Ms}ms`)
  check('在线连接数已统计', perf.body?.connections >= 2, String(perf.body?.connections))

  host.send('rematch')
  const backToLobby = await waitRoomState(host, (room) => room.state === 'WAITING', 5000)
  check('再来一局回到 WAITING', backToLobby.payload?.room?.state === 'WAITING', JSON.stringify(backToLobby.payload?.room?.state))
  check('局数 +1', backToLobby.payload?.room?.round === 2, String(backToLobby.payload?.room?.round))

  console.log('\n[10] 退出与销毁')
  host.send('leave')
  await sleep(300)
  const afterLeave = await api(`/api/rooms/${code}`)
  check('全员退出后房间销毁', afterLeave.status === 404, `status=${afterLeave.status}`)

  host.close()
  spectator.close()

  console.log(`\n通过 ${passed} 项，失败 ${failures.length} 项`)
  if (failures.length > 0) {
    console.error('失败项：')
    failures.forEach((f) => console.error(` - ${f}`))
    process.exit(1)
  }
}

main().catch((error) => {
  console.error('\n联调脚本异常：', error)
  process.exit(1)
})
