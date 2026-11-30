/**
 * UI 视觉与运行时自检：用无头 Edge 走一遍 首页 → 大厅 → 对局
 * 用法：node scripts/ui-check.mjs [--base <url>] [--out <dir>] [--width n] [--height n]
 * 前置：Edge 以 --remote-debugging-port=9222 启动
 */

import { mkdir, writeFile } from 'node:fs/promises'
import path from 'node:path'

// 支持 `--key value` / `--key=value` / `-k value`，未命中的裸参数按位置兜底
const FLAGS = { '--base': 'base', '--url': 'base', '--out': 'out', '--width': 'width', '--height': 'height' }
const argv = process.argv.slice(2)
const opts = {}
const positional = []
for (let i = 0; i < argv.length; i++) {
  const token = argv[i]
  const eq = token.indexOf('=')
  const key = eq > 0 ? token.slice(0, eq) : token
  const slot = FLAGS[key]
  if (slot) {
    opts[slot] = eq > 0 ? token.slice(eq + 1) : argv[++i]
  } else {
    positional.push(token)
  }
}

const BASE = opts.base || positional[0] || 'http://127.0.0.1:8080'
const OUT = opts.out || positional[1] || path.resolve('.ui-shots')
const VIEW_WIDTH = Number(opts.width || positional[2] || 1280)
const VIEW_HEIGHT = Number(opts.height || positional[3] || 900)

if (!Number.isFinite(VIEW_WIDTH) || !Number.isFinite(VIEW_HEIGHT)) {
  console.error('参数错误：--width / --height 需为数字')
  process.exit(2)
}

const IS_MOBILE = VIEW_WIDTH < 600
const CDP_PORT = 9222

class CDP {
  constructor(url) {
    this.ws = new WebSocket(url)
    this.id = 0
    this.pending = new Map()
    this.events = []
    this.ready = new Promise((resolve, reject) => {
      this.ws.onopen = resolve
      this.ws.onerror = reject
    })
    this.ws.onmessage = (event) => {
      const message = JSON.parse(event.data)
      if (message.id && this.pending.has(message.id)) {
        const { resolve, reject } = this.pending.get(message.id)
        this.pending.delete(message.id)
        if (message.error) reject(new Error(`${message.error.message} (${JSON.stringify(message.error)})`))
        else resolve(message.result)
        return
      }
      this.events.push(message)
    }
  }

  send(method, params = {}) {
    const id = ++this.id
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject })
      this.ws.send(JSON.stringify({ id, method, params }))
    })
  }

  close() {
    try {
      this.ws.close()
    } catch {
      // ignore
    }
  }
}

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

async function pickPageTarget() {
  for (let i = 0; i < 20; i++) {
    const response = await fetch(`http://127.0.0.1:${CDP_PORT}/json/list`)
    const targets = await response.json()
    const page = targets.find((t) => t.type === 'page' && t.webSocketDebuggerUrl)
    if (page) return page
    await sleep(300)
  }
  throw new Error('未找到可用的页面目标')
}

async function screenshot(cdp, name) {
  const { data } = await cdp.send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false })
  const file = path.join(OUT, `${name}.png`)
  await writeFile(file, Buffer.from(data, 'base64'))
  console.log(`  · 截图 ${file}`)
  return file
}

async function evaluate(cdp, expression) {
  const result = await cdp.send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true })
  if (result.exceptionDetails) {
    throw new Error(`页面执行异常：${result.exceptionDetails.text} ${result.exceptionDetails.exception?.description ?? ''}`)
  }
  return result.result?.value
}

async function api(pathname, init) {
  const response = await fetch(`${BASE}${pathname}`, {
    ...init,
    headers: { 'Content-Type': 'application/json', ...(init?.headers || {}) }
  })
  return { status: response.status, body: await response.json().catch(() => null) }
}

class GuestSocket {
  constructor(url) {
    this.queue = []
    this.waiters = []
    this.ws = new WebSocket(url)
    this.opened = new Promise((resolve, reject) => {
      this.ws.onopen = resolve
      this.ws.onerror = reject
    })
    this.ws.onmessage = (event) => {
      const message = JSON.parse(event.data)
      const index = this.waiters.findIndex((w) => w.type === message.type)
      if (index >= 0) {
        const waiter = this.waiters.splice(index, 1)[0]
        waiter.resolve(message)
        return
      }
      this.queue.push(message)
    }
  }

  wait(type, timeout = 5000) {
    const index = this.queue.findIndex((m) => m.type === type)
    if (index >= 0) return Promise.resolve(this.queue.splice(index, 1)[0])
    return new Promise((resolve, reject) => {
      const waiter = { type, resolve }
      const timer = setTimeout(() => reject(new Error(`等待 ${type} 超时`)), timeout)
      waiter.resolve = (value) => {
        clearTimeout(timer)
        resolve(value)
      }
      this.waiters.push(waiter)
    })
  }

  send(type, payload = {}) {
    this.ws.send(JSON.stringify({ type, payload, seq: 1 }))
  }
}

async function main() {
  await mkdir(OUT, { recursive: true })

  const created = await api('/api/rooms', {
    method: 'POST',
    body: JSON.stringify({ nickname: '房主', settings: { durationSec: 180 } })
  })
  const code = created.body.code
  const guest = await api(`/api/rooms/${code}/join`, { method: 'POST', body: JSON.stringify({ nickname: '小明' }) })
  console.log(`准备房间 ${code}`)

  const target = await pickPageTarget()
  const cdp = new CDP(target.webSocketDebuggerUrl)
  await cdp.ready

  await cdp.send('Page.enable')
  await cdp.send('Runtime.enable')
  await cdp.send('Log.enable')
  await cdp.send('Emulation.setDeviceMetricsOverride', {
    width: VIEW_WIDTH,
    height: VIEW_HEIGHT,
    deviceScaleFactor: 1,
    mobile: IS_MOBILE
  })
  await cdp.send('Page.addScriptToEvaluateOnNewDocument', {
    source: `window.__errors = []; window.addEventListener('error', e => window.__errors.push(String(e.message)));
             window.addEventListener('unhandledrejection', e => window.__errors.push('unhandled:' + String(e.reason)));`
  })

  console.log('\n[1] 首页')
  await cdp.send('Page.navigate', { url: `${BASE}/` })
  await sleep(1500)
  await screenshot(cdp, '01-home')
  const title = await evaluate(cdp, 'document.querySelector("h1")?.textContent ?? ""')
  console.log(`  标题：${title}`)
  if (!title.includes('局域网蛇对战')) throw new Error('首页未正确渲染')

  console.log('\n[2] 大厅')
  await evaluate(
    cdp,
    `sessionStorage.setItem('snake:session:${code}', ${JSON.stringify(JSON.stringify({ token: created.body.playerToken, playerId: created.body.playerId }))})`
  )
  await cdp.send('Page.navigate', { url: `${BASE}/room/${code}` })
  await sleep(1800)

  const guestSocket = new GuestSocket(`${BASE.replace(/^http/, 'ws')}/ws?roomCode=${code}&token=${guest.body.playerToken}`)
  await guestSocket.opened
  guestSocket.send('ready', { ready: true })
  await sleep(800)

  const roomText = await evaluate(cdp, 'document.querySelector(".room-code")?.textContent ?? ""')
  console.log(`  房号显示：${roomText.trim()}`)
  const qr = await evaluate(cdp, '!!document.querySelector(".qr-wrap img")?.src.startsWith("data:image/png")')
  console.log(`  二维码已生成：${qr}`)
  const playerCount = await evaluate(cdp, 'document.querySelectorAll(".player-card").length')
  console.log(`  玩家卡片：${playerCount}`)
  await screenshot(cdp, '02-lobby')

  console.log('\n[3] 对局')
  const clicked = await evaluate(
    cdp,
    `(() => { const btn = [...document.querySelectorAll('button')].find(b => b.textContent.includes('开始游戏')); if (!btn || btn.disabled) return false; btn.click(); return true })()`
  )
  if (!clicked) console.log('  ! 开始按钮不可点击（检查房主/准备状态）')
  await sleep(3000)
  await guestSocket.wait('gameStart', 5000).catch(() => null)
  const canvasOk = await evaluate(
    cdp,
    `(() => { const c = document.querySelector('.play-stage canvas'); return !!c && c.width > 100 })()`
  )
  const hud = await evaluate(cdp, 'document.querySelector(".hud-pill")?.textContent?.trim() ?? ""')
  console.log(`  Canvas 已挂载：${canvasOk}`)
  console.log(`  HUD：${hud}`)
  await screenshot(cdp, '03-play')

  const errors = await evaluate(cdp, 'window.__errors ?? []')
  const logErrors = cdp.events
    .filter((e) => e.method === 'Log.entryAdded' && e.params.entry.level === 'error')
    .map((e) => e.params.entry.text)

  console.log('\n[4] 运行时错误')
  console.log(`  window.onerror: ${errors.length} 条`)
  console.log(`  console/log error: ${logErrors.length} 条`)
  if (errors.length) console.log(errors)
  if (logErrors.length) console.log(logErrors)

  cdp.close()
  guestSocket.ws.close()

  if (!canvasOk) throw new Error('对局页 Canvas 未渲染')
  if (errors.length > 0) throw new Error('页面存在运行时错误')
  console.log('\nUI 自检完成')
}

main().catch((error) => {
  console.error('UI 自检失败：', error)
  process.exit(1)
})
