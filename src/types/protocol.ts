/** 前后端契约（与 backend/Contracts/Wire.cs 字段一致，camelCase）。 */

export type Direction = 'up' | 'down' | 'left' | 'right'
export type MapSize = 'S' | 'M' | 'L'
export type RoomState = 'WAITING' | 'PLAYING' | 'SETTLING' | 'CLOSED'
export type PlayerStatus = 'JOINED' | 'READY' | 'PLAYING_ALIVE' | 'PLAYING_DEAD' | 'DISCONNECTED'

export interface RoomSettings {
  durationSec: number
  mapSize: MapSize
  allowBoost: boolean
  maxPlayers: number
  cumulative: boolean
}

export interface PlayerDto {
  id: string
  nickname: string
  isHost: boolean
  ready: boolean
  connected: boolean
  status: PlayerStatus
  totalScore: number
}

export interface MatchInfo {
  round: number
  tick: number
  remainSec: number
}

export interface RoomDto {
  code: string
  state: RoomState
  hostId: string
  round: number
  settings: RoomSettings
  players: PlayerDto[]
  canJoin: boolean
  joinBlockReason?: string
  match?: MatchInfo
}

export interface RoomQuery {
  code: string
  state: RoomState
  playerCount: number
  maxPlayers: number
  canJoin: boolean
  reason?: string
}

export interface RoomSummary {
  code: string
  state: RoomState
  playerCount: number
  maxPlayers: number
  hostNickname: string
  durationSec: number
  mapSize: MapSize
}

export interface CreateRoomResponse {
  code: string
  playerToken: string
  playerId: string
  room: RoomDto
}

export interface JoinRoomResponse {
  playerToken: string
  playerId: string
  room: RoomDto
}

export interface InviteResponse {
  url: string
}

export interface HealthResponse {
  status: string
  version: string
  rooms: number
  connections: number
  tickP95Ms: number
  persist: { enabled: boolean; lastWriteOk: boolean; queueDepth: number; written: number; dropped: number }
}

export interface ErrorBody {
  code: string
  message: string
}

export interface SnakeSnapshot {
  id: string
  /** 扁平坐标： [x0, y0, x1, y1, ...]，首元素为头 */
  body: number[]
  dir: Direction
  alive: boolean
  inv: boolean
}

export interface FoodSnapshot {
  x: number
  y: number
  type: 'normal' | 'gold'
}

export interface ScoreSnapshot {
  id: string
  score: number
  kills: number
  maxLength: number
  deaths: number
  alive: boolean
}

export interface Snapshot {
  tick: number
  remainSec: number
  snakes: SnakeSnapshot[]
  foods: FoodSnapshot[]
  scores: ScoreSnapshot[]
}

export interface PlayerBrief {
  id: string
  nickname: string
}

export interface GameStart {
  width: number
  height: number
  durationSec: number
  mapSize: MapSize
  allowBoost: boolean
  endsAtTick: number
  round: number
  you: string
  players: PlayerBrief[]
}

export interface RankedEntry {
  rank: number
  id: string
  nickname: string
  score: number
  kills: number
  maxLength: number
  deaths: number
  aliveSec: number
}

export interface GameOver {
  reason: 'TIMEOUT' | 'LAST_ONE' | 'HOST_END' | 'ABORT'
  roundNo: number
  ranked: RankedEntry[]
  me?: RankedEntry
  cumulative: boolean
  totals: { id: string; nickname: string; totalScore: number }[]
}

export type GameEventKind =
  | 'death'
  | 'kill'
  | 'eat'
  | 'respawn'
  | 'goldspawn'
  | 'goldexpire'
  | 'booststart'
  | 'booststop'

export interface GameEvent {
  kind: GameEventKind
  playerId?: string
  targetId?: string
  x: number
  y: number
  food?: 'normal' | 'gold'
}

export interface RoomStatePayload {
  room: RoomDto
  you?: string
}

export interface ServerMessage<T = unknown> {
  type: string
  payload: T
  ts: number
}

export const ERROR_TEXT: Record<string, string> = {
  ROOM_NOT_FOUND: '房间不存在或已结束',
  ROOM_FULL: '房间人数已满',
  ROOM_PLAYING: '本局进行中，请等待下一局',
  NAME_TAKEN: '昵称已被占用，请换一个',
  NAME_INVALID: '昵称需为 1–8 个字符',
  NOT_HOST: '只有房主可以执行该操作',
  NOT_ENOUGH_PLAYERS: '至少需要 2 名玩家才能开始',
  NOT_ALL_READY: '还有玩家未准备',
  INVALID_STATE: '当前房间状态不允许该操作',
  TOKEN_EXPIRED: '席位已释放，请重新加入',
  RATE_LIMITED: '操作过于频繁',
  SESSION_REPLACED: '该席位已在其他页面登录',
  INVALID_SETTINGS: '房间参数不合法',
  ROOM_LIMIT_REACHED: '服务繁忙，请稍后重试',
  BAD_REQUEST: '请求参数不合法'
}
