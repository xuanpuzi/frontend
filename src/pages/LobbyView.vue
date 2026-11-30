<script setup lang="ts">
import { computed, onMounted, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import ConfirmDialog from '../components/ConfirmDialog.vue'
import PlayerCard from '../components/PlayerCard.vue'
import QrPanel from '../components/QrPanel.vue'
import SettingsPanel from '../components/SettingsPanel.vue'
import { socket } from '../net/client'
import { useRoomStore } from '../stores/room'
import { useToast } from '../ui/toast'
import type { RoomSettings } from '../types/protocol'
import { ref } from 'vue'

const route = useRoute()
const router = useRouter()
const room = useRoomStore()
const toast = useToast()

const code = computed(() => String(route.params.code ?? ''))
const inviteUrl = typeof window !== 'undefined' ? `${window.location.origin}/?room=${code.value}` : ''
const showLeaveConfirm = ref(false)

const hostPlayer = computed(() => room.room?.players.find((p) => p.isHost))
const hostOffline = computed(() => !!hostPlayer.value && !hostPlayer.value.connected)

const startHint = computed(() => {
  if (!room.isHost) return ''
  if (room.connectedPlayers.length < 2) return '至少需要 2 名在线玩家'
  if (room.unreadyNames.length > 0) return `等待 ${room.unreadyNames.join('、')} 准备`
  return ''
})

onMounted(() => {
  if (!room.token && !room.restore(code.value)) {
    void router.replace({ path: '/join', query: { code: code.value } })
    return
  }
  socket.connect(code.value, room.token)
})

watch(
  () => room.room?.state,
  (state) => {
    if (state === 'PLAYING') {
      void router.push(`/room/${code.value}/play`)
    } else if (state === 'SETTLING') {
      void router.push(`/room/${code.value}/result`)
    }
  }
)

watch(
  () => room.sessionLost,
  (lost) => {
    if (!lost) return
    socket.disconnect()
    room.reset()
    toast.error('席位已失效，请重新加入')
    void router.replace({ path: '/join', query: { code: code.value } })
  }
)

function toggleReady(): void {
  socket.sendReady(!room.me?.ready)
}

function startGame(): void {
  socket.send('start')
}

function updateSettings(patch: Partial<RoomSettings>): void {
  if (!room.room) return
  socket.send('settings', { ...room.room.settings, ...patch })
}

async function copyInvite(): Promise<void> {
  try {
    await navigator.clipboard.writeText(inviteUrl)
    toast.push('邀请链接已复制', 'success')
  } catch {
    toast.push('复制失败，请手动长按链接复制', 'error')
  }
}

function leave(): void {
  socket.send('leave')
  socket.disconnect()
  room.reset()
  void router.push('/')
}

function confirmLeave(): void {
  showLeaveConfirm.value = true
}
</script>

<template>
  <div class="page">
    <div v-if="!room.room" class="card">
      <p class="muted" style="margin: 0">正在进入房间…</p>
    </div>

    <template v-else>
      <div class="two-col">
        <section class="card">
          <div class="row between">
            <div>
              <p class="tiny muted" style="margin: 0 0 4px">房号</p>
              <p class="room-code">{{ room.room.code }}</p>
            </div>
            <span class="badge" :class="room.room.state === 'WAITING' ? 'ok' : 'warn'">
              {{ room.room.state === 'WAITING' ? '等待开局' : room.room.state }}
            </span>
          </div>

          <p v-if="hostOffline" class="small" style="color: var(--warn); margin: 6px 0 0">房主重连中…</p>

          <div class="row" style="margin-top: 14px">
            <button class="btn ghost" @click="copyInvite">复制邀请链接</button>
            <span class="tiny muted">{{ inviteUrl }}</span>
          </div>

          <div class="divider"></div>

          <div class="row between" style="margin-bottom: 10px">
            <strong>玩家（{{ room.room.players.length }}/{{ room.room.settings.maxPlayers }}）</strong>
            <span class="tiny muted">房号 {{ room.room.round }} 局 · {{ room.room.settings.durationSec }} 秒</span>
          </div>

          <div class="players">
            <PlayerCard
              v-for="player in room.room.players"
              :key="player.id"
              :player="player"
              :is-me="player.id === room.playerId"
            />
          </div>

          <div class="divider"></div>

          <div class="row between">
            <div class="row">
              <button
                v-if="!room.isHost"
                class="btn lg"
                :class="room.me?.ready ? 'ghost' : 'primary'"
                @click="toggleReady"
              >
                {{ room.me?.ready ? '取消准备' : '准备' }}
              </button>
              <button v-else class="btn primary lg" :disabled="!room.canStart" @click="startGame">
                开始游戏
              </button>
              <span v-if="startHint" class="small muted">{{ startHint }}</span>
            </div>
            <button class="btn danger" @click="confirmLeave">退出房间</button>
          </div>
        </section>

        <aside class="stack">
          <div class="card">
            <QrPanel :url="inviteUrl" />
          </div>
          <div class="card">
            <div class="row between" style="margin-bottom: 12px">
              <strong>房间设置</strong>
              <span v-if="!room.isHost" class="tiny muted">仅房主可修改</span>
            </div>
            <SettingsPanel :settings="room.room.settings" :disabled="!room.isHost" @update="updateSettings" />
            <p class="tiny muted" style="margin: 12px 0 0">对局开始后设置锁定，再来一局前不可修改。</p>
          </div>
        </aside>
      </div>

      <ConfirmDialog
        v-if="showLeaveConfirm"
        title="退出房间？"
        message="退出后席位立即释放，需要重新输入房号才能回来。"
        confirm-text="退出"
        danger
        @confirm="leave"
        @cancel="showLeaveConfirm = false"
      />
    </template>
  </div>
</template>
