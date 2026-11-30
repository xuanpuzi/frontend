<script setup lang="ts">
import { computed } from 'vue'
import type { HudState } from '../stores/game'

const props = defineProps<{ hud: HudState; allowBoost: boolean }>()

const timeText = computed(() => {
  const total = Math.max(0, Math.ceil(props.hud.remainSec))
  const minutes = Math.floor(total / 60)
  const seconds = total % 60
  return `${minutes}:${seconds.toString().padStart(2, '0')}`
})

const boostText = computed(() => {
  if (!props.allowBoost) return '加速已禁用'
  if (props.hud.length <= 3) return '长度不足'
  return props.hud.boosting ? '加速中' : '可加速'
})
</script>

<template>
  <div class="hud">
    <div class="hud-top">
      <div class="hud-pill">
        <span>得分 <strong>{{ hud.score }}</strong></span>
        <span>长度 <strong>{{ hud.length }}</strong></span>
        <span>击杀 <strong>{{ hud.kills }}</strong></span>
      </div>
      <div class="hud-pill">
        <span class="hud-timer">{{ timeText }}</span>
      </div>
    </div>
    <div class="hud-bottom">
      <div class="hud-pill">
        <span>{{ boostText }}</span>
        <span v-if="hud.invincible" class="badge ok">无敌</span>
      </div>
    </div>
  </div>
</template>
