import { describe, expect, it } from 'vitest'
import { headDistance, interpolateBody, toPoints } from '../src/game/interpolate'

describe('interpolateBody', () => {
  it('把扁平坐标转成点序列', () => {
    expect(toPoints([1, 2, 3, 4])).toEqual([
      [1, 2],
      [3, 4]
    ])
  })

  it('按 alpha 在两帧之间线性插值', () => {
    const prev = [2, 2, 1, 2]
    const curr = [4, 2, 3, 2]
    const mid = interpolateBody(curr, prev, 0.5)

    expect(mid[0]).toEqual([3, 2])
    expect(mid[1]).toEqual([2, 2])
  })

  it('alpha 越界时收敛到端点', () => {
    const prev = [2, 2, 1, 2]
    const curr = [4, 2, 3, 2]

    expect(interpolateBody(curr, prev, -1)[0]).toEqual([2, 2])
    expect(interpolateBody(curr, prev, 5)[0]).toEqual([4, 2])
  })

  it('长度不一致时直接采用当前帧', () => {
    const curr = [4, 2, 3, 2, 2, 2]
    const prev = [3, 2, 2, 2]

    expect(interpolateBody(curr, prev, 0.5)).toEqual(toPoints(curr))
  })

  it('跳跃过大时吸附，避免拉面条', () => {
    const prev = [2, 2, 1, 2]
    const curr = [12, 2, 11, 2]

    expect(interpolateBody(curr, prev, 0.5, 3)).toEqual(toPoints(curr))
  })

  it('缺少上一帧时使用当前帧', () => {
    const curr = [4, 2, 3, 2]
    expect(interpolateBody(curr, null, 0.5)).toEqual(toPoints(curr))
  })

  it('头部位移按曼哈顿距离计算', () => {
    expect(headDistance([[1, 1]], [[3, 2]])).toBe(3)
  })
})
