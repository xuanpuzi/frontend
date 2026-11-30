import type { Direction } from '../types/protocol'

const KEY_MAP: Record<string, Direction> = {
  ArrowUp: 'up',
  ArrowDown: 'down',
  ArrowLeft: 'left',
  ArrowRight: 'right',
  w: 'up',
  s: 'down',
  a: 'left',
  d: 'right',
  W: 'up',
  S: 'down',
  A: 'left',
  D: 'right'
}

const OPPOSITE: Record<Direction, Direction> = {
  up: 'down',
  down: 'up',
  left: 'right',
  right: 'left'
}

const MIN_SEND_INTERVAL = 1000 / 30

/**
 * 输入采集：键盘/摇杆 → 方向指令。
 * 前端做反向过滤与 30 次/秒节流，值不变不发（PRD 4.3）；服务端仍二次校验。
 */
export class InputController {
  private current: Direction
  private boost = false
  private lastSentAt = 0
  private lastDir: Direction | null = null
  private lastBoost = false
  private timer: ReturnType<typeof setTimeout> | null = null
  private pending: { dir: Direction; boost: boolean } | null = null
  private attached = false

  constructor(
    private readonly send: (dir: Direction | null, boost: boolean) => void,
    initialDirection: Direction = 'right'
  ) {
    this.current = initialDirection
  }

  attach(): void {
    if (this.attached) return
    this.attached = true
    window.addEventListener('keydown', this.onKeyDown)
    window.addEventListener('keyup', this.onKeyUp)
    window.addEventListener('blur', this.onBlur)
  }

  detach(): void {
    if (!this.attached) return
    this.attached = false
    window.removeEventListener('keydown', this.onKeyDown)
    window.removeEventListener('keyup', this.onKeyUp)
    window.removeEventListener('blur', this.onBlur)
    if (this.timer) clearTimeout(this.timer)
    this.timer = null
  }

  setDirection(direction: Direction | null): void {
    if (!direction) return
    if (OPPOSITE[this.current] === direction) return // 反向保护
    if (this.current === direction && this.lastDir === direction) return
    this.current = direction
    this.schedule()
  }

  setBoost(value: boolean): void {
    if (this.boost === value) return
    this.boost = value
    this.schedule(true)
  }

  /** 场景切换时同步服务端已知朝向。 */
  reset(direction: Direction): void {
    this.current = direction
    this.lastDir = null
    this.lastBoost = !this.boost
  }

  private onKeyDown = (event: KeyboardEvent): void => {
    if (event.key === ' ') {
      event.preventDefault()
      this.setBoost(true)
      return
    }
    const direction = KEY_MAP[event.key]
    if (!direction) return
    event.preventDefault()
    this.setDirection(direction)
  }

  private onKeyUp = (event: KeyboardEvent): void => {
    if (event.key === ' ') {
      event.preventDefault()
      this.setBoost(false)
    }
  }

  private onBlur = (): void => {
    if (this.boost) this.setBoost(false)
  }

  private schedule(force = false): void {
    this.pending = { dir: this.current, boost: this.boost }
    const now = performance.now()
    const wait = MIN_SEND_INTERVAL - (now - this.lastSentAt)

    if (force || wait <= 0) {
      this.flush()
      return
    }
    if (this.timer) return
    this.timer = setTimeout(() => {
      this.timer = null
      this.flush()
    }, wait)
  }

  private flush(): void {
    const pending = this.pending
    if (!pending) return
    this.pending = null

    if (this.lastDir === pending.dir && this.lastBoost === pending.boost) return

    this.lastDir = pending.dir
    this.lastBoost = pending.boost
    this.lastSentAt = performance.now()
    this.send(pending.dir, pending.boost)
  }
}

export { OPPOSITE }
