<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue'
import { GameRenderer } from '../game/renderer'
import type { GameEvent, Snapshot } from '../types/protocol'

const props = defineProps<{
  getSnapshot: () => Snapshot | null
  getMyId: () => string
  getMap: () => { width: number; height: number } | null
}>()

const canvas = ref<HTMLCanvasElement | null>(null)
let renderer: GameRenderer | null = null

onMounted(() => {
  if (!canvas.value) return
  renderer = new GameRenderer(canvas.value, {
    getSnapshot: props.getSnapshot,
    getMyId: props.getMyId,
    getMap: props.getMap
  })
  renderer.start()
})

onBeforeUnmount(() => {
  renderer?.dispose()
  renderer = null
})

function pushEffect(event: GameEvent): void {
  renderer?.addEffect(event)
}

defineExpose({ pushEffect })
</script>

<template>
  <canvas ref="canvas" aria-label="对局画面"></canvas>
</template>
