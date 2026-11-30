<script setup lang="ts">
import { ref } from 'vue'
import type { Direction } from '../types/protocol'

const emit = defineEmits<{ (event: 'direction', value: Direction): void }>()

const knob = ref({ x: 0, y: 0 })
const DEAD_ZONE = 0.2
let pointerId: number | null = null
let lastDirection: Direction | null = null

function apply(clientX: number, clientY: number, el: HTMLElement): void {
  const rect = el.getBoundingClientRect()
  const cx = rect.left + rect.width / 2
  const cy = rect.top + rect.height / 2
  const radius = rect.width / 2
  let dx = (clientX - cx) / radius
  let dy = (clientY - cy) / radius

  const magnitude = Math.hypot(dx, dy)
  if (magnitude > 1) {
    dx /= magnitude
    dy /= magnitude
  }
  knob.value = { x: dx * radius * 0.55, y: dy * radius * 0.55 }

  if (magnitude < DEAD_ZONE) return

  const direction: Direction =
    Math.abs(dx) >= Math.abs(dy) ? (dx > 0 ? 'right' : 'left') : dy > 0 ? 'down' : 'up'

  if (direction !== lastDirection) {
    lastDirection = direction
    emit('direction', direction)
  }
}

function onPointerDown(event: PointerEvent): void {
  pointerId = event.pointerId
  ;(event.currentTarget as HTMLElement).setPointerCapture(event.pointerId)
  apply(event.clientX, event.clientY, event.currentTarget as HTMLElement)
}

function onPointerMove(event: PointerEvent): void {
  if (pointerId !== event.pointerId) return
  apply(event.clientX, event.clientY, event.currentTarget as HTMLElement)
}

function onPointerUp(event: PointerEvent): void {
  if (pointerId !== event.pointerId) return
  pointerId = null
  knob.value = { x: 0, y: 0 }
}

function reset(): void {
  pointerId = null
  knob.value = { x: 0, y: 0 }
  lastDirection = null
}

defineExpose({ reset })
</script>

<template>
  <div
    class="joystick"
    role="application"
    aria-label="虚拟摇杆"
    @pointerdown.prevent="onPointerDown"
    @pointermove.prevent="onPointerMove"
    @pointerup.prevent="onPointerUp"
    @pointercancel.prevent="onPointerUp"
  >
    <div class="joystick-knob" :style="{ transform: `translate(${knob.x}px, ${knob.y}px)` }"></div>
  </div>
</template>
