import { computed, ref } from 'vue'
import { defineStore } from 'pinia'
import type { GameEvent, GameOver, GameStart, RankedEntry, Snapshot } from '../types/protocol'

export interface HudState {
  score: number
  kills: number
  deaths: number
  length: number
  maxLength: number
  alive: boolean
  invincible: boolean
  remainSec: number
  boosting: boolean
  respawnIn: number
}

export interface LeaderRow {
  id: string
  nickname: string
  score: number
  kills: number
  alive: boolean
  me: boolean
  rank: number
}

const HUD_INTERVAL_MS = 250

export const useGameStore = defineStore('game', () => {
  const start = ref<GameStart | null>(null)
  const result = ref<GameOver | null>(null)
  const myId = ref('')
  const hud = ref<HudState>({
    score: 0,
    kills: 0,
    deaths: 0,
    length: 0,
    maxLength: 0,
    alive: false,
    invincible: false,
    remainSec: 0,
    boosting: false,
    respawnIn: 0
  })
  const leaderboard = ref<LeaderRow[]>([])

  /** 20Hz 快照不进入 Vue 响应式：Canvas 直接读取，避免每帧 diff（PRD 6.12）。 */
  let latest: Snapshot | null = null
  const effects: GameEvent[] = []
  let lastHudAt = 0
  let deathAt = 0

  const myRank = computed<RankedEntry | undefined>(() => result.value?.ranked.find((r) => r.id === myId.value))
  const champion = computed<RankedEntry | undefined>(() => result.value?.ranked[0])

  function getLatest(): Snapshot | null {
    return latest
  }

  function drainEffects(): GameEvent[] {
    if (effects.length === 0) return []
    const copy = effects.splice(0, effects.length)
    return copy
  }

  function applyStart(payload: GameStart, playerId: string): void {
    start.value = payload
    myId.value = playerId || payload.you
    result.value = null
    latest = null
    deathAt = 0
    lastHudAt = 0
    hud.value = {
      score: 0,
      kills: 0,
      deaths: 0,
      length: 3,
      maxLength: 3,
      alive: true,
      invincible: true,
      remainSec: payload.durationSec,
      boosting: false,
      respawnIn: 0
    }
    leaderboard.value = payload.players.map((p, index) => ({
      id: p.id,
      nickname: p.nickname,
      score: 0,
      kills: 0,
      alive: true,
      me: p.id === myId.value,
      rank: index + 1
    }))
  }

  function applySnapshot(snapshot: Snapshot): void {
    latest = snapshot
    const now = performance.now()
    if (now - lastHudAt < HUD_INTERVAL_MS) return
    lastHudAt = now

    const mine = snapshot.snakes.find((s) => s.id === myId.value)
    const myScore = snapshot.scores.find((s) => s.id === myId.value)
    const alive = !!mine?.alive

    if (!alive && mine === undefined && deathAt === 0) {
      // 幽灵态移除后不再立刻显示倒计时，由 death 事件驱动
    }

    hud.value = {
      ...hud.value,
      score: myScore?.score ?? 0,
      kills: myScore?.kills ?? 0,
      deaths: myScore?.deaths ?? 0,
      length: mine ? mine.body.length / 2 : 0,
      maxLength: myScore?.maxLength ?? hud.value.maxLength,
      alive,
      invincible: !!mine?.inv,
      remainSec: snapshot.remainSec,
      respawnIn: deathAt > 0 ? Math.max(0, Math.ceil((deathAt - Date.now()) / 1000)) : 0
    }

    const names = new Map(start.value?.players.map((p) => [p.id, p.nickname]) ?? [])
    const rows: LeaderRow[] = snapshot.scores
      .map((s) => ({
        id: s.id,
        nickname: names.get(s.id) ?? '玩家',
        score: s.score,
        kills: s.kills,
        alive: s.alive,
        me: s.id === myId.value,
        rank: 0
      }))
      .sort((a, b) => b.score - a.score || b.kills - a.kills)

    rows.forEach((row, index) => {
      row.rank = index + 1
    })

    const mineRow = rows.find((r) => r.me)
    const top = rows.slice(0, 3)
    if (mineRow && !top.some((r) => r.me)) top.push(mineRow)
    leaderboard.value = top
  }

  function pushEvent(event: GameEvent): void {
    effects.push(event)
    if (effects.length > 200) effects.splice(0, effects.length - 200)

    if (event.kind === 'death' && event.playerId === myId.value) {
      deathAt = Date.now() + 3000
      hud.value = { ...hud.value, alive: false, respawnIn: 3 }
    }
    if (event.kind === 'respawn' && event.playerId === myId.value) {
      deathAt = 0
      hud.value = { ...hud.value, alive: true, respawnIn: 0, invincible: true }
    }
    if (event.kind === 'booststop' && event.playerId === myId.value) {
      hud.value = { ...hud.value, boosting: false }
    }
  }

  function setBoosting(value: boolean): void {
    hud.value = { ...hud.value, boosting: value }
  }

  function applyGameOver(payload: GameOver): void {
    result.value = payload
    deathAt = 0
  }

  function reset(): void {
    start.value = null
    result.value = null
    latest = null
    effects.length = 0
    deathAt = 0
    lastHudAt = 0
    leaderboard.value = []
  }

  return {
    start,
    result,
    myId,
    hud,
    leaderboard,
    myRank,
    champion,
    getLatest,
    drainEffects,
    applyStart,
    applySnapshot,
    pushEvent,
    setBoosting,
    applyGameOver,
    reset
  }
})
