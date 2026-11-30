export type Point = [number, number]

export function toPoints(body: number[]): Point[] {
  const points: Point[] = []
  for (let i = 0; i + 1 < body.length; i += 2) {
    points.push([body[i], body[i + 1]])
  }
  return points
}

/** 头部位移（曼哈顿距离），用于“跳变过大直接吸附”的保护。 */
export function headDistance(a: Point[], b: Point[]): number {
  if (a.length === 0 || b.length === 0) return Number.POSITIVE_INFINITY
  return Math.abs(a[0][0] - b[0][0]) + Math.abs(a[0][1] - b[0][1])
}

/**
 * 其他玩家 100ms 插值：两帧长度一致才插值，跳跃过大或缺失上一帧则直接吸附（PRD 4.4）。
 */
export function interpolateBody(
  current: number[],
  previous: number[] | null,
  alpha: number,
  maxSnap = 3
): Point[] {
  const curr = toPoints(current)
  if (!previous || previous.length !== current.length) return curr

  const prev = toPoints(previous)
  if (headDistance(curr, prev) > maxSnap) return curr

  const clamped = Math.min(1, Math.max(0, alpha))
  return curr.map((point, index) => {
    const from = prev[index] ?? point
    return [from[0] + (point[0] - from[0]) * clamped, from[1] + (point[1] - from[1]) * clamped]
  })
}
