import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { InputController } from '../src/game/input'
// 你好呀！

describe('InputController', () => {
  let send: ReturnType<typeof vi.fn>
  let controller: InputController

  beforeEach(() => {
    send = vi.fn()
    controller = new InputController(send, 'right')
    controller.attach()
  })

  afterEach(() => {
    controller.detach()
  })

  it('向上行发送方向与加速状态', () => {
    controller.setDirection('up')
    expect(send).toHaveBeenCalledWith('up', false)
  })

  it('拦截 180° 反向输入', () => {
    controller.setDirection('left')
    expect(send).not.toHaveBeenCalled()
  })

  it('值未变化不重复发送', () => {
    controller.setDirection('down')
    controller.setDirection('down')
    expect(send).toHaveBeenCalledTimes(1)
  })

  it('加速状态变化单独发送', () => {
    controller.setDirection('down')
    controller.setBoost(true)
    expect(send).toHaveBeenLastCalledWith('down', true)
    controller.setBoost(true)
    expect(send).toHaveBeenCalledTimes(2)
  })

  it('detach 后不再监听键盘', () => {
    controller.detach()
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowUp' }))
    expect(send).not.toHaveBeenCalled()
  })
})
