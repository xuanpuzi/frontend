<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import GameCanvas from '../components/GameCanvas.vue'
import Leaderboard from '../components/Leaderboard.vue'
import { socket } from '../net/client'
import { useGameStore } from '../stores/game'

const route = useRoute()
const router = useRouter()
const game = useGameStore()

const code = computed(() => String(route.params.code ?? ''))
const canvasRef = ref<InstanceType<typeof GameCanvas> | null>(null)
let effectTimer: number | undefined

const getSnapshot = () => game.getLatest()
const getMyId = () => ''
const getMap = () => (game.start ? { width: game.start.width, height: game.start.height } : null)

onMounted(() => {
  socket.connect(code.value, '', true)
  effectTimer = window.setInterval(() => {
    const effects = game.drainEffects()
    for (const effect of effects) canvasRef.value?.pushEffect(effect)
  }, 120)
})

onBeforeUnmount(() => {
  if (effectTimer) window.clearInterval(effectTimer)
  socket.disconnect()
  game.reset()
})
</script>

<template>
  <div class="page">
    <div class="row between" style="margin-bottom: 10px">
      <div class="row">
        <span class="badge primary">观战 · 房间 {{ code }}</span>
        <span v-if="game.start" class="badge">第 {{ game.start.round }} 局</span>
      </div>
      <button class="btn ghost" @click="router.push('/')">返回首页</button>
    </div>

    <div class="play-stage">
      <GameCanvas ref="canvasRef" :get-snapshot="getSnapshot" :get-my-id="getMyId" :get-map="getMap" />
      <div style="position: absolute; top: 16px; right: 16px">
        <Leaderboard :rows="game.leaderboard" title="实时排名" />
      </div>
      <div v-if="!game.start" class="respawn-overlay" style="background: rgba(15, 23, 42, 0.6)">
        <div style="font-size: 18px">等待对局开始…</div>
      </div>
    </div>

    <p class="tiny muted" style="margin: 10px 0 0">公共屏为只读观战：不占用席位、不接收输入。</p>
  </div>
</template>
