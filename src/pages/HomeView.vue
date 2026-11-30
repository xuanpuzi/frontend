<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { api, ApiError } from '../net/http'
import { useRoomStore } from '../stores/room'
import { useToast } from '../ui/toast'
import type { HealthResponse } from '../types/protocol'

const router = useRouter()
const route = useRoute()
const room = useRoomStore()
const toast = useToast()

const nickname = ref(room.nickname)
const health = ref<HealthResponse | null>(null)
const healthError = ref(false)
const nicknameError = ref('')
const origin = typeof window !== 'undefined' ? window.location.origin : ''
let timer: number | undefined

onMounted(async () => {
  const fromQr = route.query.room
  if (typeof fromQr === 'string' && /^\d{6}$/.test(fromQr)) {
    await router.replace({ path: '/join', query: { code: fromQr } })
    return
  }
  await refreshHealth()
  timer = window.setInterval(refreshHealth, 10000)
})

onBeforeUnmount(() => {
  if (timer) window.clearInterval(timer)
})

async function refreshHealth(): Promise<void> {
  try {
    health.value = await api.health()
    healthError.value = false
  } catch {
    healthError.value = true
  }
}

function validate(): boolean {
  const value = nickname.value.trim()
  if (value.length < 1 || value.length > 8) {
    nicknameError.value = '昵称需为 1–8 个字符'
    return false
  }
  nicknameError.value = ''
  room.setNickname(value)
  return true
}

async function onCreate(): Promise<void> {
  if (!validate()) return
  try {
    const code = await room.createRoom()
    await router.push(`/room/${code}`)
  } catch (error) {
    toast.error(error instanceof ApiError ? error.message : '创建房间失败')
  }
}

async function onJoin(): Promise<void> {
  if (!validate()) return
  await router.push('/join')
}
</script>

<template>
  <div class="page">
    <div class="two-col">
      <section class="card">
        <h1 class="title">局域网蛇对战</h1>
        <p class="subtitle">一台笔记本起服务，同一 Wi-Fi 下扫码即玩。2–8 人同房，3 分钟一局，死了能复活。</p>

        <div class="field">
          <label for="nickname">你的昵称</label>
          <input
            id="nickname"
            v-model="nickname"
            class="input"
            :class="{ invalid: !!nicknameError }"
            maxlength="8"
            placeholder="1–8 个字符，房间内唯一"
            autocomplete="nickname"
            @input="nicknameError = ''"
            @keyup.enter="onCreate"
          />
          <span v-if="nicknameError" class="tiny" style="color: var(--danger)">{{ nicknameError }}</span>
        </div>

        <div class="row" style="margin-top: 18px">
          <button class="btn primary lg" :disabled="room.busy" @click="onCreate">
            {{ room.busy ? '创建中…' : '创建房间' }}
          </button>
          <button class="btn ghost lg" @click="onJoin">加入房间</button>
        </div>

        <div class="divider"></div>

        <ul class="rule-list">
          <li>固定墙地图，吃果实变长，撞墙或撞蛇会死，3 秒后自动复活。</li>
          <li>普通果实 +1 分，金色果实 +5 分，撞死他人 +2 分。</li>
          <li>倒计时结束按「得分 → 击杀 → 最长 → 死亡次数」排名。</li>
        </ul>
      </section>

      <aside class="stack">
        <div class="card">
          <div class="row between" style="margin-bottom: 10px">
            <strong>服务状态</strong>
            <span class="badge" :class="healthError ? 'danger' : 'ok'">
              <span class="dot" :class="healthError ? 'offline' : 'online'"></span>
              {{ healthError ? '连接失败' : '运行中' }}
            </span>
          </div>
          <div v-if="health" class="stack small">
            <div class="row between"><span class="muted">版本</span><span>v{{ health.version }}</span></div>
            <div class="row between"><span class="muted">房间数</span><span>{{ health.rooms }}</span></div>
            <div class="row between"><span class="muted">在线连接</span><span>{{ health.connections }}</span></div>
            <div class="row between"><span class="muted">tick P95</span><span>{{ health.tickP95Ms }} ms</span></div>
          </div>
          <p v-else class="small muted" style="margin: 0">正在读取服务信息…</p>
        </div>

        <div class="card">
          <div class="field">
            <label>当前访问地址</label>
            <code class="small" style="word-break: break-all">{{ origin }}</code>
          </div>
          <p class="tiny muted" style="margin: 10px 0 0">
            若手机打不开，请确认与发起机在同一 Wi-Fi，并关闭路由器的「AP 隔离」。
          </p>
        </div>
      </aside>
    </div>
  </div>
</template>
