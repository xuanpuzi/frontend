<script setup lang="ts">
import type { PlayerDto } from '../types/protocol'

defineProps<{ player: PlayerDto; isMe: boolean }>()
</script>

<template>
  <div class="player-card" :class="{ me: isMe, offline: !player.connected }">
    <div class="player-name">
      <span>{{ player.nickname }}</span>
      <span v-if="player.isHost" class="badge primary">房主</span>
      <span v-if="isMe" class="badge">我</span>
    </div>
    <div class="row tiny muted" style="justify-content: space-between">
      <span>
        <template v-if="!player.connected">已断线，保留席位</template>
        <template v-else-if="player.ready">已准备</template>
        <template v-else>未准备</template>
      </span>
      <span v-if="player.totalScore > 0">{{ player.totalScore }} 分</span>
    </div>
  </div>
</template>
