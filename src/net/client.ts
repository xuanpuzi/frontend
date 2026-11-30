import { ref } from 'vue'
import { SocketClient, type ConnectionState } from './socket'

/** 全局连接状态与延迟，供外壳状态条订阅。 */
export const connectionState = ref<ConnectionState>('idle')
export const latencyMs = ref(0)

export const socket = new SocketClient({
  onStatus: (state) => {
    connectionState.value = state
    if (state !== 'online') latencyMs.value = 0
  },
  onLatency: (ms) => {
    latencyMs.value = ms
  }
})
