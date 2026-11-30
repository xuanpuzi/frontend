<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import ConfirmDialog from '../components/ConfirmDialog.vue'
import { socket } from '../net/client'
import { useGameStore } from '../stores/game'
import { useRoomStore } from '../stores/room'
import { useToast } from '../ui/toast'

const route = useRoute()
const router = useRouter()
const room = useRoomStore()
const game = useGameStore()
const toast = useToast()

const code = computed(() => String(route.params.code ?? ''))
const showLeaveConfirm = ref(false)
const copied = ref(false)

const result = computed(() => game.result)
const champion = computed(() => result.value?.ranked[0])
const myEntry = computed(() => result.value?.ranked.find((r) => r.id === room.playerId) ?? result.value?.me)
const totals = computed(() => (result.value?.cumulative ? result.value.totals : []))

onMounted(() => {
  if (!room.token && !room.restore(code.value)) {
    void router.replace({ path: '/join', query: { code: code.value } })
    return
  }
  // 刷新后重连：服务端会补发 roomState + gameOver
  socket.connect(code.value, room.token)
})

watch(
  () => room.room?.state,
  (state) => {
    if (state === 'WAITING') void router.replace(`/room/${code.value}`)
  }
)

function rematch(): void {
  socket.send('rematch')
}

function leave(): void {
  socket.send('leave')
  socket.disconnect()
  game.reset()
  room.reset()
  void router.push('/')
}

async function copyScore(): Promise<void> {
  if (!result.value) return
  const lines = result.value.ranked.map(
    (entry) => `${entry.rank}. ${entry.nickname}  得分 ${entry.score}  击杀 ${entry.kills}  最长 ${entry.maxLength}  死亡 ${entry.deaths}`
  )
  const text = `【局域网蛇对战】房号 ${code.value} 第 ${result.value.roundNo} 局\n${lines.join('\n')}`
  try {
    await navigator.clipboard.writeText(text)
    copied.value = true
    toast.push('战绩已复制', 'success')
    window.setTimeout(() => (copied.value = false), 1500)
  } catch {
    toast.push('复制失败', 'error')
  }
}
</script>

<template>
  <div class="page">
    <div v-if="!result" class="card">
      <p class="muted" style="margin: 0">正在读取结算结果…</p>
    </div>

    <template v-else>
      <section class="card">
        <div class="row between">
          <div>
            <p class="tiny muted" style="margin: 0 0 4px">第 {{ result.roundNo }} 局结束 · {{ result.reason }}</p>
            <h1 class="title" style="margin: 0">
              <template v-if="champion">🏆 {{ champion.nickname }} 获胜</template>
              <template v-else>本局结束</template>
            </h1>
          </div>
          <div class="row">
            <span v-if="myEntry" class="badge primary">我的名次 {{ myEntry.rank }}</span>
            <button class="btn ghost" @click="copyScore">{{ copied ? '已复制' : '复制战绩' }}</button>
          </div>
        </div>

        <div class="divider"></div>

        <div style="overflow-x: auto">
          <table class="rank-table">
            <thead>
              <tr>
                <th>名次</th>
                <th>玩家</th>
                <th>得分</th>
                <th>击杀</th>
                <th>最长</th>
                <th>死亡</th>
                <th>存活</th>
              </tr>
            </thead>
            <tbody>
              <tr
                v-for="entry in result.ranked"
                :key="entry.id"
                :class="{ champion: entry.rank === 1, me: entry.id === room.playerId }"
              >
                <td class="rank-no">{{ entry.rank }}</td>
                <td>
                  {{ entry.nickname }}
                  <span v-if="entry.id === room.playerId" class="badge" style="margin-left: 6px">我</span>
                </td>
                <td>{{ entry.score }}</td>
                <td>{{ entry.kills }}</td>
                <td>{{ entry.maxLength }}</td>
                <td>{{ entry.deaths }}</td>
                <td>{{ entry.aliveSec }}s</td>
              </tr>
            </tbody>
          </table>
        </div>

        <div v-if="totals.length > 0" style="margin-top: 18px">
          <strong class="small">房间累计总分</strong>
          <div class="players" style="margin-top: 8px">
            <div v-for="item in totals" :key="item.id" class="player-card">
              <div class="player-name">{{ item.nickname }}</div>
              <div class="tiny muted">{{ item.totalScore }} 分</div>
            </div>
          </div>
        </div>

        <div class="divider"></div>

        <div class="row between">
          <div class="row">
            <button v-if="room.isHost" class="btn primary lg" @click="rematch">再来一局</button>
            <span v-else class="small muted">等待房主发起「再来一局」</span>
          </div>
          <button class="btn danger" @click="showLeaveConfirm = true">退出房间</button>
        </div>
      </section>
    </template>

    <ConfirmDialog
      v-if="showLeaveConfirm"
      title="退出房间？"
      message="退出后房号席位释放，需要重新加入才能继续。"
      confirm-text="退出"
      danger
      @confirm="leave"
      @cancel="showLeaveConfirm = false"
    />
  </div>
</template>
