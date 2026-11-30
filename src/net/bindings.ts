import type { Pinia } from 'pinia'
import { socket } from './client'
import { useRoomStore } from '../stores/room'
import { useGameStore } from '../stores/game'
import { useToast } from '../ui/toast'
import { ERROR_TEXT, type GameEvent, type GameOver, type GameStart, type RoomStatePayload, type Snapshot } from '../types/protocol'

/** 全局消息绑定：只在此处把服务端消息分发给 store，页面不直接解析协议。 */
export function bindSocketEvents(pinia: Pinia): void {
  const room = useRoomStore(pinia)
  const game = useGameStore(pinia)
  const toast = useToast()

  socket.on('roomState', (payload) => {
    room.applyState(payload as RoomStatePayload)
  })

  socket.on('gameStart', (payload) => {
    game.applyStart(payload as GameStart, room.playerId)
  })

  socket.on('snapshot', (payload) => {
    game.applySnapshot(payload as Snapshot)
  })

  socket.on('event', (payload) => {
    game.pushEvent(payload as GameEvent)
  })

  socket.on('gameOver', (payload) => {
    game.applyGameOver(payload as GameOver)
  })

  socket.on('error', (payload) => {
    const error = payload as { code?: string; message?: string }
    const code = error.code ?? 'BAD_REQUEST'
    toast.error(error.message || ERROR_TEXT[code] || '操作失败')
    if (code === 'SESSION_REPLACED' || code === 'TOKEN_EXPIRED' || code === 'ROOM_NOT_FOUND') {
      room.markSessionLost()
    }
  })
}
