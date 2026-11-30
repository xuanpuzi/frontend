<script setup lang="ts">
import { computed } from 'vue'
import ToastHost from './components/ToastHost.vue'
import { connectionState, latencyMs } from './net/client'

const statusText = computed(() => {
  switch (connectionState.value) {
    case 'online':
      return '已连接'
    case 'connecting':
      return '连接中'
    case 'reconnecting':
      return '重连中'
    case 'closed':
      return '已断开'
    default:
      return ''
  }
})

const dotClass = computed(() => {
  if (connectionState.value === 'online') return 'online'
  if (connectionState.value === 'connecting' || connectionState.value === 'reconnecting') return 'warn'
  return 'offline'
})
</script>

<template>
  <div class="app-shell">
    <header class="app-header">
      <RouterLink to="/" class="brand" style="color: inherit">
        <span class="brand-mark" aria-hidden="true">蛇</span>
        <span>局域网蛇对战</span>
      </RouterLink>

      <div class="row" style="gap: 8px">
        <span v-if="statusText" class="badge" :class="connectionState === 'online' ? 'ok' : 'warn'">
          <span class="dot" :class="dotClass"></span>
          {{ statusText }}
          <template v-if="connectionState === 'online' && latencyMs > 0">· {{ latencyMs }}ms</template>
        </span>
      </div>
    </header>

    <main class="app-main">
      <RouterView />
    </main>

    <ToastHost />
  </div>
</template>
