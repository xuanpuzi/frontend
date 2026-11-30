<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { ApiError } from '../net/http'
import { useRoomStore } from '../stores/room'

const router = useRouter()
const route = useRoute()
const room = useRoomStore()

const code = ref(typeof route.query.code === 'string' ? route.query.code.replace(/\D/g, '').slice(0, 6) : '')
const nickname = ref(room.nickname)
const errorText = ref('')
const busy = ref(false)
const failedAttempts = ref(0)
const lockRemain = ref(0)
let lockTimer: number | undefined

const boxes = computed(() => Array.from({ length: 6 }, (_, index) => code.value[index] ?? ''))
const canSubmit = computed(() => code.value.length === 6 && nickname.value.trim().length > 0 && lockRemain.value === 0)

onMounted(() => window.addEventListener('keydown', onKeyDown))
onBeforeUnmount(() => {
  window.removeEventListener('keydown', onKeyDown)
  if (lockTimer) window.clearInterval(lockTimer)
})

function onKeyDown(event: KeyboardEvent): void {
  if (/^[0-9]$/.test(event.key)) {
    event.preventDefault()
    append(event.key)
    return
  }
  if (event.key === 'Backspace') {
    event.preventDefault()
    backspace()
  }
  if (event.key === 'Enter' && canSubmit.value) {
    void submit()
  }
}

function append(digit: string): void {
  if (code.value.length >= 6 || lockRemain.value > 0) return
  errorText.value = ''
  code.value += digit
}

function backspace(): void {
  code.value = code.value.slice(0, -1)
  errorText.value = ''
}

function startLock(): void {
  lockRemain.value = 30
  lockTimer = window.setInterval(() => {
    lockRemain.value -= 1
    if (lockRemain.value <= 0 && lockTimer) {
      window.clearInterval(lockTimer)
      lockTimer = undefined
      failedAttempts.value = 0
    }
  }, 1000)
}

async function submit(): Promise<void> {
  if (!canSubmit.value || busy.value) return
  const trimmed = nickname.value.trim()
  if (trimmed.length < 1 || trimmed.length > 8) {
    errorText.value = '昵称需为 1–8 个字符'
    return
  }

  busy.value = true
  errorText.value = ''
  room.setNickname(trimmed)
  try {
    await room.joinRoom(code.value)
    await router.push(`/room/${code.value}`)
  } catch (error) {
    const message = error instanceof ApiError ? error.message : '加入失败，请重试'
    errorText.value = message
    failedAttempts.value += 1
    if (failedAttempts.value >= 5) startLock()
  } finally {
    busy.value = false
  }
}
</script>

<template>
  <div class="page" style="max-width: 520px">
    <section class="card">
      <div class="row between">
        <h1 class="title" style="font-size: 26px">加入房间</h1>
        <RouterLink class="small" to="/">返回首页</RouterLink>
      </div>
      <p class="subtitle">输入房主提供的 6 位房号，或直接用系统相机扫邀请码。</p>

      <div class="code-boxes" aria-hidden="true">
        <div v-for="(box, index) in boxes" :key="index" class="code-box" :class="{ filled: !!box }">
          {{ box }}
        </div>
      </div>
      <p class="sr-only" aria-live="polite">已输入 {{ code.length }} 位房号</p>

      <div class="field" style="margin-top: 16px">
        <label for="join-nickname">昵称</label>
        <input id="join-nickname" v-model="nickname" class="input" maxlength="8" placeholder="1–8 个字符" />
      </div>

      <p v-if="errorText" class="small" style="color: var(--danger); margin: 10px 0 0">{{ errorText }}</p>
      <p v-if="lockRemain > 0" class="small" style="color: var(--warn); margin: 6px 0 0">
        尝试次数过多，请 {{ lockRemain }} 秒后再试
      </p>

      <div class="keypad" style="margin-top: 14px">
        <button v-for="digit in ['1', '2', '3', '4', '5', '6', '7', '8', '9']" :key="digit" @click="append(digit)">
          {{ digit }}
        </button>
        <button aria-label="清空" @click="code = ''">清空</button>
        <button @click="append('0')">0</button>
        <button aria-label="删除" @click="backspace">⌫</button>
      </div>

      <button class="btn primary block lg" style="margin-top: 16px" :disabled="!canSubmit || busy" @click="submit">
        {{ busy ? '加入中…' : '加入房间' }}
      </button>

      <p class="tiny muted" style="margin: 12px 0 0">
        局域网 http 环境下网页内无法调用摄像头，请用手机自带相机扫码。
      </p>
    </section>
  </div>
</template>
