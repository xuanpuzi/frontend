import type { Direction, ServerMessage } from '../types/protocol'

export type ConnectionState = 'idle' | 'connecting' | 'online' | 'reconnecting' | 'closed'

type Handler = (payload: unknown, message: ServerMessage) => void

export interface SocketOptions {
  onStatus?: (state: ConnectionState, detail?: string) => void
  onLatency?: (ms: number) => void
}

const PING_INTERVAL = 5000
const MAX_BACKOFF = 8000
const MAX_QUEUE = 50

/**
 * 全局单例 WebSocket：应用外壳持有一条连接，路由切换不重建（PRD 4.1）。
 * 心跳 5s；断开后指数退避 1/2/4/8s 重连；重连成功由服务端下发全量 roomState 恢复。
 */
export class SocketClient {
  private ws: WebSocket | null = null
  private roomCode = ''
  private token = ''
  private spectate = false
  private readonly handlers = new Map<string, Set<Handler>>()
  private readonly queue: string[] = []
  private pingTimer: ReturnType<typeof setInterval> | null = null
  private reconnectTimer: ReturnType<typeof setTimeout> | null = null
  private attempts = 0
  private manualClose = false
  private pendingPingTs = 0
  private readonly options: SocketOptions

  constructor(options: SocketOptions = {}) {
    this.options = options
  }

  get state(): ConnectionState {
    if (!this.ws) return 'idle'
    switch (this.ws.readyState) {
      case WebSocket.CONNECTING:
        return this.attempts > 0 ? 'reconnecting' : 'connecting'
      case WebSocket.OPEN:
        return 'online'
      default:
        return this.attempts > 0 ? 'reconnecting' : 'closed'
    }
  }

  on(type: string, handler: Handler): () => void {
    let bucket = this.handlers.get(type)
    if (!bucket) {
      bucket = new Set()
      this.handlers.set(type, bucket)
    }
    bucket.add(handler)
    return () => bucket?.delete(handler)
  }

  connect(roomCode: string, token: string, spectate = false): void {
    const sameTarget = this.roomCode === roomCode && this.token === token && this.spectate === spectate
    if (sameTarget && this.ws && (this.ws.readyState === WebSocket.OPEN || this.ws.readyState === WebSocket.CONNECTING)) {
      return
    }

    this.teardown()
    this.roomCode = roomCode
    this.token = token
    this.spectate = spectate
    this.manualClose = false
    this.attempts = 0
    this.open()
  }

  disconnect(): void {
    this.manualClose = true
    this.teardown()
    this.options.onStatus?.('closed')
  }

  send(type: string, payload: unknown = {}, seq = 0): void {
    const frame = JSON.stringify({ type, payload, seq })
    if (this.ws?.readyState === WebSocket.OPEN) {
      this.ws.send(frame)
      return
    }
    if (this.queue.length >= MAX_QUEUE) this.queue.shift()
    this.queue.push(frame)
  }

  sendReady(ready: boolean): void {
    this.send('ready', { ready }, Date.now() % 100000)
  }

  sendInput(dir: Direction | null, boost: boolean): void {
    this.send('input', { dir, boost, seq: Date.now() % 100000 })
  }

  private open(): void {
    const scheme = location.protocol === 'https:' ? 'wss' : 'ws'
    const params = new URLSearchParams({ roomCode: this.roomCode })
    if (this.spectate) params.set('spectate', '1')
    else params.set('token', this.token)

    const url = `${scheme}://${location.host}/ws?${params.toString()}`
    this.options.onStatus?.(this.attempts > 0 ? 'reconnecting' : 'connecting')

    const ws = new WebSocket(url)
    this.ws = ws

    ws.onopen = () => {
      this.attempts = 0
      this.options.onStatus?.('online')
      this.flushQueue()
      this.startHeartbeat()
      this.emit('__open', {})
    }

    ws.onmessage = (event) => {
      let message: ServerMessage
      try {
        message = JSON.parse(event.data as string) as ServerMessage
      } catch {
        return
      }

      if (message.type === 'pong') {
        const ts = (message.payload as { clientTs?: number } | undefined)?.clientTs
        if (ts) this.options.onLatency?.(Math.max(0, Date.now() - ts))
        return
      }

      this.emit(message.type, message.payload ?? {}, message)
    }

    ws.onclose = () => {
      this.stopHeartbeat()
      if (this.manualClose) {
        this.options.onStatus?.('closed')
        return
      }
      this.scheduleReconnect()
    }

    ws.onerror = () => {
      // 交给 onclose 统一处理
    }
  }

  private scheduleReconnect(): void {
    if (this.reconnectTimer) return
    const delay = Math.min(1000 * 2 ** Math.min(this.attempts, 3), MAX_BACKOFF)
    this.attempts += 1
    this.options.onStatus?.('reconnecting', `第 ${this.attempts} 次重连`)
    this.reconnectTimer = setTimeout(() => {
      this.reconnectTimer = null
      if (this.manualClose) return
      this.open()
    }, delay)
  }

  private startHeartbeat(): void {
    this.stopHeartbeat()
    this.pingTimer = setInterval(() => {
      if (this.ws?.readyState !== WebSocket.OPEN) return
      this.pendingPingTs = Date.now()
      this.ws.send(JSON.stringify({ type: 'ping', payload: { ts: this.pendingPingTs }, seq: 0 }))
    }, PING_INTERVAL)
  }

  private stopHeartbeat(): void {
    if (this.pingTimer) {
      clearInterval(this.pingTimer)
      this.pingTimer = null
    }
  }

  private flushQueue(): void {
    while (this.queue.length > 0 && this.ws?.readyState === WebSocket.OPEN) {
      const frame = this.queue.shift()
      if (frame) this.ws.send(frame)
    }
  }

  private teardown(): void {
    this.stopHeartbeat()
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer)
      this.reconnectTimer = null
    }
    if (this.ws) {
      this.ws.onopen = null
      this.ws.onmessage = null
      this.ws.onclose = null
      this.ws.onerror = null
      try {
        this.ws.close()
      } catch {
        // 忽略
      }
      this.ws = null
    }
    this.queue.length = 0
  }

  private emit(type: string, payload: unknown, message?: ServerMessage): void {
    const bucket = this.handlers.get(type)
    if (!bucket) return
    const envelope: ServerMessage = message ?? { type, payload, ts: Date.now() }
    bucket.forEach((handler) => handler(payload, envelope))
  }
}
