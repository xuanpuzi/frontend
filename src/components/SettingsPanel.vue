<script setup lang="ts">
import type { MapSize, RoomSettings } from '../types/protocol'

const props = defineProps<{ settings: RoomSettings; disabled?: boolean }>()
const emit = defineEmits<{ (event: 'update', patch: Partial<RoomSettings>): void }>()

const durations = [60, 120, 180, 300]
const maps: { value: MapSize; label: string }[] = [
  { value: 'S', label: '小 40×28' },
  { value: 'M', label: '中 60×40' },
  { value: 'L', label: '大 80×52' }
]
const capacities = [4, 6, 8]

function patch(part: Partial<RoomSettings>): void {
  if (props.disabled) return
  emit('update', part)
}
</script>

<template>
  <div class="settings-grid">
    <div class="field">
      <label>单局时长</label>
      <div class="segmented">
        <button
          v-for="item in durations"
          :key="item"
          :class="{ active: settings.durationSec === item }"
          :disabled="disabled"
          @click="patch({ durationSec: item })"
        >
          {{ item }}s
        </button>
      </div>
    </div>

    <div class="field">
      <label>地图尺寸</label>
      <div class="segmented">
        <button
          v-for="item in maps"
          :key="item.value"
          :class="{ active: settings.mapSize === item.value }"
          :disabled="disabled"
          @click="patch({ mapSize: item.value })"
        >
          {{ item.label }}
        </button>
      </div>
    </div>

    <div class="field">
      <label>人数上限</label>
      <div class="segmented">
        <button
          v-for="item in capacities"
          :key="item"
          :class="{ active: settings.maxPlayers === item }"
          :disabled="disabled"
          @click="patch({ maxPlayers: item })"
        >
          {{ item }} 人
        </button>
      </div>
    </div>

    <div class="field">
      <label>加速</label>
      <div class="segmented">
        <button :class="{ active: settings.allowBoost }" :disabled="disabled" @click="patch({ allowBoost: true })">
          允许
        </button>
        <button :class="{ active: !settings.allowBoost }" :disabled="disabled" @click="patch({ allowBoost: false })">
          禁止
        </button>
      </div>
    </div>

    <div class="field">
      <label>累计模式</label>
      <div class="segmented">
        <button :class="{ active: !settings.cumulative }" :disabled="disabled" @click="patch({ cumulative: false })">
          关闭
        </button>
        <button :class="{ active: settings.cumulative }" :disabled="disabled" @click="patch({ cumulative: true })">
          开启
        </button>
      </div>
    </div>
  </div>
</template>
