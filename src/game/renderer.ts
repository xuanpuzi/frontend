import type { Direction, GameEvent, Snapshot, SnakeSnapshot } from '../types/protocol'
import { interpolateBody, toPoints, type Point } from './interpolate'

interface Frame {
  snapshot: Snapshot
  at: number
}

interface Particle {
  x: number
  y: number
  vx: number
  vy: number
  life: number
  maxLife: number
  color: string
  size: number
}

const PALETTE = [
  '#38bdf8',
  '#fb7185',
  '#facc15',
  '#4ade80',
  '#a78bfa',
  '#fb923c',
  '#22d3ee',
  '#e879f9'
]

const INTERPOLATION_DELAY = 100
const MAX_SNAP_DISTANCE = 3

export interface RendererOptions {
  getSnapshot: () => Snapshot | null
  getMyId: () => string
  getMap: () => { width: number; height: number } | null
}

/**
 * Canvas 2D 渲染：rAF 驱动，其他玩家 100ms 插值，自己的蛇直取最新帧（PRD 4.4）。
 * 全程不触发 Vue 响应式更新。
 */
export class GameRenderer {
  private readonly ctx: CanvasRenderingContext2D
  private raf = 0
  private frames: Frame[] = []
  private particles: Particle[] = []
  private lastTs = 0
  private resizeObserver: ResizeObserver | null = null
  private viewWidth = 640
  private viewHeight = 360

  constructor(
    private readonly canvas: HTMLCanvasElement,
    private readonly options: RendererOptions
  ) {
    const ctx = canvas.getContext('2d')
    if (!ctx) throw new Error('当前浏览器不支持 Canvas 2D')
    this.ctx = ctx
    this.resize()

    this.resizeObserver = new ResizeObserver(() => this.resize())
    if (canvas.parentElement) this.resizeObserver.observe(canvas.parentElement)
  }

  start(): void {
    if (this.raf) return
    this.lastTs = performance.now()
    const loop = (ts: number) => {
      this.raf = requestAnimationFrame(loop)
      const dt = Math.min(64, ts - this.lastTs)
      this.lastTs = ts
      this.syncFrames(ts)
      this.draw(ts, dt)
    }
    this.raf = requestAnimationFrame(loop)
  }

  stop(): void {
    if (this.raf) cancelAnimationFrame(this.raf)
    this.raf = 0
  }

  dispose(): void {
    this.stop()
    this.resizeObserver?.disconnect()
    this.resizeObserver = null
  }

  addEffect(event: GameEvent): void {
    const colors: Record<string, string> = {
      death: '#f87171',
      kill: '#fbbf24',
      eat: '#34d399',
      respawn: '#60a5fa',
      goldspawn: '#facc15',
      goldexpire: '#94a3b8'
    }
    const color = colors[event.kind] ?? '#94a3b8'
    const count = event.kind === 'death' ? 18 : event.kind === 'eat' ? 8 : 10
    for (let i = 0; i < count; i++) {
      const angle = Math.random() * Math.PI * 2
      const speed = 0.02 + Math.random() * 0.07
      this.particles.push({
        x: event.x + 0.5,
        y: event.y + 0.5,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        life: 1,
        maxLife: 420 + Math.random() * 320,
        color,
        size: 2 + Math.random() * 3
      })
    }
  }

  private resize(): void {
    const dpr = Math.min(window.devicePixelRatio || 1, 2)
    const parent = this.canvas.parentElement
    const width = parent?.clientWidth || this.canvas.clientWidth || 640
    const height = parent?.clientHeight || this.canvas.clientHeight || 360
    this.canvas.width = Math.floor(width * dpr)
    this.canvas.height = Math.floor(height * dpr)
    this.canvas.style.width = `${width}px`
    this.canvas.style.height = `${height}px`
    this.viewWidth = width
    this.viewHeight = height
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
  }

  private syncFrames(now: number): void {
    const snapshot = this.options.getSnapshot()
    if (!snapshot) return
    const last = this.frames[this.frames.length - 1]
    if (!last || last.snapshot.tick !== snapshot.tick) {
      this.frames.push({ snapshot, at: now })
      if (this.frames.length > 6) this.frames.splice(0, this.frames.length - 6)
    }
  }

  private draw(now: number, dt: number): void {
    const ctx = this.ctx
    const width = this.viewWidth
    const height = this.viewHeight

    ctx.clearRect(0, 0, width, height)
    const map = this.options.getMap()
    const snapshot = this.frames[this.frames.length - 1]?.snapshot ?? null

    if (!map || !snapshot) {
      this.drawPlaceholder(width, height)
      return
    }

    const cell = Math.min(width / map.width, height / map.height)
    const originX = (width - cell * map.width) / 2
    const originY = (height - cell * map.height) / 2

    this.drawArena(width, height, map, cell, originX, originY)
    this.drawFoods(snapshot, cell, originX, originY, now)
    this.drawSnakes(snapshot, cell, originX, originY, now)
    this.drawParticles(dt, cell, originX, originY)
  }

  private drawPlaceholder(width: number, height: number): void {
    const ctx = this.ctx
    ctx.fillStyle = '#0b1220'
    ctx.fillRect(0, 0, width, height)
    ctx.fillStyle = '#64748b'
    ctx.font = '14px system-ui, sans-serif'
    ctx.textAlign = 'center'
    ctx.fillText('等待对局数据…', width / 2, height / 2)
  }

  private drawArena(
    width: number,
    height: number,
    map: { width: number; height: number },
    cell: number,
    ox: number,
    oy: number
  ): void {
    const ctx = this.ctx
    ctx.fillStyle = '#0b1220'
    ctx.fillRect(0, 0, width, height)

    const innerX = ox + cell
    const innerY = oy + cell
    const innerW = (map.width - 2) * cell
    const innerH = (map.height - 2) * cell

    const gradient = ctx.createLinearGradient(0, innerY, 0, innerY + innerH)
    gradient.addColorStop(0, '#111c2e')
    gradient.addColorStop(1, '#0d1626')
    ctx.fillStyle = gradient
    ctx.fillRect(innerX, innerY, innerW, innerH)

    ctx.strokeStyle = 'rgba(148, 163, 184, 0.08)'
    ctx.lineWidth = 1
    ctx.beginPath()
    for (let x = 1; x < map.width - 1; x++) {
      ctx.moveTo(innerX + (x - 1) * cell + 0.5, innerY)
      ctx.lineTo(innerX + (x - 1) * cell + 0.5, innerY + innerH)
    }
    for (let y = 1; y < map.height - 1; y++) {
      ctx.moveTo(innerX, innerY + (y - 1) * cell + 0.5)
      ctx.lineTo(innerX + innerW, innerY + (y - 1) * cell + 0.5)
    }
    ctx.stroke()

    ctx.fillStyle = '#1e293b'
    ctx.strokeStyle = 'rgba(71, 85, 105, 0.6)'
    for (let x = 0; x < map.width; x++) {
      this.block(ctx, ox + x * cell, oy, cell)
      this.block(ctx, ox + x * cell, oy + (map.height - 1) * cell, cell)
    }
    for (let y = 1; y < map.height - 1; y++) {
      this.block(ctx, ox, oy + y * cell, cell)
      this.block(ctx, ox + (map.width - 1) * cell, oy + y * cell, cell)
    }
  }

  private block(ctx: CanvasRenderingContext2D, x: number, y: number, cell: number): void {
    ctx.fillRect(x, y, cell, cell)
    ctx.strokeRect(x + 0.5, y + 0.5, cell - 1, cell - 1)
  }

  private drawFoods(
    snapshot: Snapshot,
    cell: number,
    ox: number,
    oy: number,
    now: number
  ): void {
    const ctx = this.ctx
    for (const food of snapshot.foods) {
      const cx = ox + (food.x + 0.5) * cell
      const cy = oy + (food.y + 0.5) * cell
      const pulse = 1 + Math.sin(now / 260 + food.x) * 0.08
      const radius = (food.type === 'gold' ? cell * 0.38 : cell * 0.3) * pulse

      ctx.save()
      if (food.type === 'gold') {
        ctx.shadowColor = 'rgba(250, 204, 21, 0.8)'
        ctx.shadowBlur = cell * 0.9
        ctx.fillStyle = '#facc15'
      } else {
        ctx.shadowColor = 'rgba(52, 211, 153, 0.5)'
        ctx.shadowBlur = cell * 0.4
        ctx.fillStyle = '#34d399'
      }
      ctx.beginPath()
      ctx.arc(cx, cy, radius, 0, Math.PI * 2)
      ctx.fill()
      ctx.restore()

      if (food.type === 'gold') {
        ctx.fillStyle = 'rgba(255, 255, 255, 0.85)'
        ctx.beginPath()
        ctx.arc(cx - radius * 0.3, cy - radius * 0.3, radius * 0.22, 0, Math.PI * 2)
        ctx.fill()
      }
    }
  }

  private drawSnakes(
    snapshot: Snapshot,
    cell: number,
    ox: number,
    oy: number,
    now: number
  ): void {
    const order = [...snapshot.snakes]
    const me = this.options.getMyId()
    order.sort((a, b) => (a.id === me ? 1 : 0) - (b.id === me ? 1 : 0))

    order.forEach((snake) => {
      if (!snake.alive) return
      const index = snapshot.snakes.findIndex((s) => s.id === snake.id)
      const color = PALETTE[Math.max(0, index) % PALETTE.length]
      const points = this.interpolatedBody(snake, now)
      if (points.length === 0) return

      const ctx = this.ctx
      ctx.save()
      ctx.globalAlpha = snake.inv ? 0.45 : 1
      ctx.fillStyle = color
      ctx.shadowColor = snake.id === me ? 'rgba(56, 189, 248, 0.55)' : 'transparent'
      ctx.shadowBlur = snake.id === me ? cell * 0.6 : 0

      for (let i = points.length - 1; i >= 1; i--) {
        const [x, y] = points[i]
        const inset = cell * 0.12
        this.roundedRect(ox + x * cell + inset, oy + y * cell + inset, cell - inset * 2, cell - inset * 2, cell * 0.28)
        ctx.fill()
      }

      const [hx, hy] = points[0]
      const inset = cell * 0.05
      this.roundedRect(ox + hx * cell + inset, oy + hy * cell + inset, cell - inset * 2, cell - inset * 2, cell * 0.32)
      ctx.fill()

      this.drawHeadMarker(snake, ox + (hx + 0.5) * cell, oy + (hy + 0.5) * cell, cell)

      if (snake.inv) {
        ctx.strokeStyle = 'rgba(226, 232, 240, 0.9)'
        ctx.lineWidth = Math.max(1, cell * 0.06)
        ctx.setLineDash([cell * 0.22, cell * 0.16])
        this.roundedRect(ox + hx * cell + 1, oy + hy * cell + 1, cell - 2, cell - 2, cell * 0.3)
        ctx.stroke()
      }
      ctx.restore()
    })
  }

  private drawHeadMarker(
    snake: SnakeSnapshot,
    cx: number,
    cy: number,
    cell: number
  ): void {
    const ctx = this.ctx
    const dir = snake.dir
    const eyeOffset = cell * 0.18
    const eyeRadius = Math.max(1.2, cell * 0.075)
    const forward = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] }[dir] ?? [1, 0]
    const side = { up: [1, 0], down: [1, 0], left: [0, 1], right: [0, 1] }[dir] ?? [0, 1]

    ctx.fillStyle = '#0b1220'
    for (const sign of [-1, 1]) {
      const ex = cx + forward[0] * eyeOffset + side[0] * eyeOffset * sign
      const ey = cy + forward[1] * eyeOffset + side[1] * eyeOffset * sign
      ctx.beginPath()
      ctx.arc(ex, ey, eyeRadius, 0, Math.PI * 2)
      ctx.fill()
    }

    // 方向指示：头前方的小三角（不依赖颜色区分）
    ctx.fillStyle = 'rgba(255, 255, 255, 0.85)'
    ctx.beginPath()
    const tipX = cx + forward[0] * cell * 0.36
    const tipY = cy + forward[1] * cell * 0.36
    ctx.moveTo(tipX, tipY)
    ctx.lineTo(cx + forward[0] * cell * 0.16 + side[0] * cell * 0.12, cy + forward[1] * cell * 0.16 + side[1] * cell * 0.12)
    ctx.lineTo(cx + forward[0] * cell * 0.16 - side[0] * cell * 0.12, cy + forward[1] * cell * 0.16 - side[1] * cell * 0.12)
    ctx.closePath()
    ctx.fill()
  }

  private roundedRect(x: number, y: number, w: number, h: number, r: number): void {
    const ctx = this.ctx
    const radius = Math.min(r, w / 2, h / 2)
    ctx.beginPath()
    ctx.moveTo(x + radius, y)
    ctx.arcTo(x + w, y, x + w, y + h, radius)
    ctx.arcTo(x + w, y + h, x, y + h, radius)
    ctx.arcTo(x, y + h, x, y, radius)
    ctx.arcTo(x, y, x + w, y, radius)
    ctx.closePath()
  }

  private interpolatedBody(snake: SnakeSnapshot, now: number): Point[] {
    const curr = this.frames[this.frames.length - 1]
    const prev = this.frames[this.frames.length - 2]

    if (!curr || !prev || snake.id === this.options.getMyId()) return toPoints(snake.body)

    const prevSnake = prev.snapshot.snakes.find((s) => s.id === snake.id)
    if (!prevSnake) return toPoints(snake.body)

    const alphaTarget = curr.at - INTERPOLATION_DELAY
    const alpha = (alphaTarget - prev.at) / Math.max(1, curr.at - prev.at)
    void now
    return interpolateBody(snake.body, prevSnake.body, alpha, MAX_SNAP_DISTANCE)
  }

  private drawParticles(dt: number, cell: number, ox: number, oy: number): void {
    const ctx = this.ctx
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i]
      p.life -= dt / p.maxLife
      if (p.life <= 0) {
        this.particles.splice(i, 1)
        continue
      }
      p.x += p.vx * (dt / 16)
      p.y += p.vy * (dt / 16)
      ctx.save()
      ctx.globalAlpha = Math.max(0, p.life)
      ctx.fillStyle = p.color
      ctx.beginPath()
      ctx.arc(ox + p.x * cell, oy + p.y * cell, p.size * p.life, 0, Math.PI * 2)
      ctx.fill()
      ctx.restore()
    }
  }
}

export type { Direction }
