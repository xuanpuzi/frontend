import type {
  CreateRoomResponse,
  ErrorBody,
  HealthResponse,
  InviteResponse,
  JoinRoomResponse,
  RoomQuery,
  RoomSettings,
  RoomSummary
} from '../types/protocol'
import { ERROR_TEXT } from '../types/protocol'

export class ApiError extends Error {
  constructor(
    public readonly code: string,
    message?: string
  ) {
    super(message || ERROR_TEXT[code] || '请求失败')
    this.name = 'ApiError'
  }
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(path, {
    ...init,
    headers: { 'Content-Type': 'application/json', ...(init?.headers || {}) }
  })

  if (!response.ok) {
    let body: ErrorBody | null = null
    try {
      body = (await response.json()) as ErrorBody
    } catch {
      body = null
    }
    throw new ApiError(body?.code || 'BAD_REQUEST', body?.message)
  }

  if (response.status === 204) return undefined as T
  return (await response.json()) as T
}

export interface CreateRoomPayload {
  nickname: string
  settings?: Partial<RoomSettings>
}

export const api = {
  health: () => request<HealthResponse>('/api/health'),

  createRoom: (payload: CreateRoomPayload) =>
    request<CreateRoomResponse>('/api/rooms', {
      method: 'POST',
      body: JSON.stringify(payload)
    }),

  joinRoom: (code: string, nickname: string) =>
    request<JoinRoomResponse>(`/api/rooms/${encodeURIComponent(code)}/join`, {
      method: 'POST',
      body: JSON.stringify({ nickname })
    }),

  queryRoom: (code: string) => request<RoomQuery>(`/api/rooms/${encodeURIComponent(code)}`),

  invite: (code: string) => request<InviteResponse>(`/api/rooms/${encodeURIComponent(code)}/qrcode`),

  listRooms: () => request<RoomSummary[]>('/api/rooms')
}
