<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import ConfirmDialog from '../components/ConfirmDialog.vue'
import GameCanvas from '../components/GameCanvas.vue'
import HudBar from '../components/HudBar.vue'
import Joystick from '../components/Joystick.vue'
import Leaderboard from '../components/Leaderboard.vue'
import { InputController } from '../game/input'
import { socket } from '../net/client'
import { useGameStore } from '../stores/game'
import { useRoomStore } from '../stores/room'
import type { Direction } from '../types/protocol'

const route = useRoute()
const router = useRouter()
const room = useRoomStore()
const game = useGameStore()

const code = computed(() => String(route.params.code ?? ''))
const canvasRef = ref<InstanceType<typeof GameCanvas> | null>(null)
const showExitConfirm = ref(false)
const countdown = ref<number | null>(3)
const allowBoost = computed(() => game.start?.allowBoost ?? true)
const isPortrait = ref(false)

let input: InputController | null = null
let effectTimer: number | undefined
let countdownTimer: number | undefined

const getSnapshot = () => game.getLatest()
const getMyId = () => room.playerId || game.myId
const getMap = () => (game.start ? { width: game.start.width, height: game.start.height } : null)

onMounted(() => {
  if (!room.token && !room.restore(code.value)) {
    void router.replace({ path: '/join', query: { code: code.value } })
    return
  }

  socket.connect(code.value, room.token)

  input = new InputController((dir, boost) => socket.sendInput(dir, boost))
  input.attach()

  effectTimer = window.setInterval(() => {
    const effects = game.drainEffects()
    for (const effect of effects) canvasRef.value?.pushEffect(effect)
  }, 120)

  countdownTimer = window.setInterval(() => {
    if (countdown.value === null) return
    countdown.value -= 1
    if (countdown.value < 0) {
      countdown.value = null
      if (countdownTimer) window.clearInterval(countdownTimer)
    }
  }, 700)

  checkOrientation()
  window.addEventListener('resize', checkOrientation)
  document.addEventListener('visibilitychange', onVisibility)
})

onBeforeUnmount(() => {
  input?.detach()
  input = null
  if (effectTimer) window.clearInterval(effectTimer)
  if (countdownTimer) window.clearInterval(countdownTimer)
  window.removeEventListener('resize', checkOrientation)
  document.removeEventListener('visibilitychange', onVisibility)
})

watch(
  () => game.result,
  (result) => {
    if (result) void router.replace(`/room/${code.value}/result`)
  }
)

watch(
  () => room.room?.state,
  (state) => {
    if (state === 'SETTLING') void router.replace(`/room/${code.value}/result`)
    else if (state === 'WAITING') void router.replace(`/room/${code.value}`)
  }
)

watch(
  () => room.sessionLost,
  (lost) => {
    if (!lost) return
    socket.disconnect()
    room.reset()
    void router.replace('/')
  }
)

function checkOrientation(): void {
  isPortrait.value = window.innerHeight > window.innerWidth && window.innerWidth < 860
}

function onVisibility(): void {
  if (document.visibilityState !== 'visible') return
  // 移动端切后台会挂起连接：回前台强制重连并全量同步（PRD 6.8）
  if (room.token) socket.connect(code.value, room.token)
}

function onDirection(direction: Direction): void {
  input?.setDirection(direction)
}

function setBoost(value: boolean): void {
  input?.setBoost(value)
  game.setBoosting(value)
}

function requestExit(): void {
  showExitConfirm.value = true
}

function confirmExit(): void {
  socket.send('leave')
  socket.disconnect()
  game.reset()
  room.reset()
  void router.replace('/')
}
</script>

<template>
  <div class="page">
    <div v-if="isPortrait" class="landscape-hint">
      <span>↻</span>
      <span>横屏体验更佳：画面更大，摇杆更好按（可继续竖屏游玩）。</span>
    </div>

    <div class="row between" style="margin-bottom: 10px">
      <div class="row">
        <span class="badge primary">房间 {{ code }}</span>
        <span class="badge">{{ game.start ? `第 ${game.start.round} 局` : '准备中' }}</span>
        <span v-if="!allowBoost" class="badge warn">加速已禁用</span>
      </div>
      <button class="btn ghost" @click="requestExit">退出</button>
    </div>

    <div class="play-stage">
      <GameCanvas
        ref="canvasRef"
        :get-snapshot="getSnapshot"
        :get-my-id="getMyId"
        :get-map="getMap"
      />

      <HudBar :hud="game.hud" :allow-boost="allowBoost" />

      <div style="position: absolute; top: 58px; right: 14px">
        <Leaderboard :rows="game.leaderboard" />
      </div>

      <div v-if="!game.hud.alive && game.hud.respawnIn > 0" class="respawn-overlay">
        <div>
          <div class="big">{{ game.hud.respawnIn }}</div>
          <div style="margin-top: 6px; font-size: 14px">秒后复活</div>
        </div>
      </div>

      <div v-if="countdown !== null" class="respawn-overlay" style="background: rgba(15, 23, 42, 0.45)">
        <div style="font-size: 56px; font-weight: 800">{{ countdown > 0 ? countdown : 'GO' }}</div>
      </div>

      <Joystick @direction="onDirection" />
      <button
        class="boost-btn"
        :class="{ active: game.hud.boosting }"
        :disabled="!allowBoost || game.hud.length <= 3"
        @pointerdown.prevent="setBoost(true)"
        @pointerup.prevent="setBoost(false)"
        @pointerleave.prevent="setBoost(false)"
        @pointercancel.prevent="setBoost(false)"
      >
        加速
      </button>
    </div>

    <p class="tiny muted" style="margin: 10px 0 0">
      键盘：↑↓←→ / WASD 转向，按住空格加速；手机：左下摇杆 + 右下加速键。
    </p>

    <ConfirmDialog
      v-if="showExitConfirm"
      title="退出本局？"
      message="对局仍在进行，退出会释放你的席位，分数不再计入本局排名。"
      confirm-text="退出"
      danger
      @confirm="confirmExit"
      @cancel="showExitConfirm = false"
    />
  </div>
</template>
