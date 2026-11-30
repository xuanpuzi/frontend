<script setup lang="ts">
import type { LeaderRow } from '../stores/game'

defineProps<{ rows: LeaderRow[]; title?: string }>()
</script>

<template>
  <div class="leaderboard">
    <div class="leaderboard-title">{{ title || '实时排名' }}</div>
    <div
      v-for="row in rows"
      :key="row.id"
      class="leader-row"
      :class="{ me: row.me, dead: !row.alive }"
    >
      <span>{{ row.rank }}. {{ row.nickname }}</span>
      <span>{{ row.score }}</span>
    </div>
  </div>
</template>
