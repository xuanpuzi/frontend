import { computed, ref } from 'vue'
import { defineStore } from 'pinia'
import { api, ApiError, type CreateRoomPayload } from '../net/http'
import type { PlayerDto, RoomDto, RoomSettings, RoomStatePayload } from '../types/protocol'
import { ERROR_TEXT } from '../types/protocol'
import { clearSession, loadNickname, loadSession, saveNickname, saveSession } from '../utils/storage'

export const useRoomStore = defineStore('room', () => {
  const nickname = ref(loadNickname())
  const room = ref<RoomDto | null>(null)
  const playerId = ref('')
  const token = ref('')
  const error = ref('')
  const busy = ref(false)
  const sessionLost = ref(false)

  const isHost = computed(() => !!room.value && room.value.hostId === playerId.value)
  const me = computed<PlayerDto | undefined>(() => room.value?.players.find((p) => p.id === playerId.value))
  const connectedPlayers = computed(() => room.value?.players.filter((p) => p.connected) ?? [])
  const readyGate = computed(() => {
    const players = connectedPlayers.value
    if (players.length < 2) return false
    return players.filter((p) => !p.isHost).every((p) => p.ready)
  })
  const canStart = computed(() => isHost.value && readyGate.value)
  const unreadyNames = computed(() =>
    connectedPlayers.value.filter((p) => !p.isHost && !p.ready).map((p) => p.nickname)
  )

  function setNickname(value: string): void {
    nickname.value = value.trim()
    saveNickname(nickname.value)
  }

  function applyState(payload: RoomStatePayload): void {
    room.value = payload.room
  }

  function applyRoom(roomDto: RoomDto, id: string, playerToken: string): void {
    room.value = roomDto
    playerId.value = id
    token.value = playerToken
    saveSession(roomDto.code, { token: playerToken, playerId: id })
  }

  function restore(code: string): boolean {
    const session = loadSession(code)
    if (!session) return false
    token.value = session.token
    playerId.value = session.playerId
    return true
  }

  async function createRoom(settings?: Partial<RoomSettings>): Promise<string> {
    busy.value = true
    error.value = ''
    try {
      const payload: CreateRoomPayload = { nickname: nickname.value, settings }
      const result = await api.createRoom(payload)
      saveNickname(nickname.value)
      applyRoom(result.room, result.playerId, result.playerToken)
      return result.code
    } catch (e) {
      error.value = e instanceof ApiError ? e.message : ERROR_TEXT.BAD_REQUEST
      throw e
    } finally {
      busy.value = false
    }
  }

  async function joinRoom(code: string): Promise<string> {
    busy.value = true
    error.value = ''
    try {
      const result = await api.joinRoom(code, nickname.value)
      saveNickname(nickname.value)
      applyRoom(result.room, result.playerId, result.playerToken)
      return code
    } catch (e) {
      error.value = e instanceof ApiError ? e.message : ERROR_TEXT.BAD_REQUEST
      throw e
    } finally {
      busy.value = false
    }
  }

  function reset(): void {
    if (room.value) clearSession(room.value.code)
    room.value = null
    playerId.value = ''
    token.value = ''
    sessionLost.value = false
  }

  function markSessionLost(): void {
    sessionLost.value = true
    if (room.value) clearSession(room.value.code)
  }

  function clearError(): void {
    error.value = ''
  }

  return {
    nickname,
    room,
    playerId,
    token,
    error,
    busy,
    sessionLost,
    isHost,
    me,
    connectedPlayers,
    canStart,
    unreadyNames,
    setNickname,
    applyState,
    applyRoom,
    restore,
    createRoom,
    joinRoom,
    reset,
    markSessionLost,
    clearError
  }
})
