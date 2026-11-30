<script setup lang="ts">
withDefaults(
  defineProps<{
    title: string
    message?: string
    confirmText?: string
    cancelText?: string
    danger?: boolean
  }>(),
  { message: '', confirmText: '确认', cancelText: '取消', danger: false }
)

defineEmits<{ (event: 'confirm'): void; (event: 'cancel'): void }>()
</script>

<template>
  <div class="modal-mask" @click.self="$emit('cancel')">
    <div class="modal" role="dialog" aria-modal="true">
      <h3 style="margin: 0 0 8px; font-size: 18px">{{ title }}</h3>
      <p v-if="message" class="muted small" style="margin: 0 0 18px">{{ message }}</p>
      <div class="row" style="justify-content: flex-end">
        <button class="btn ghost" @click="$emit('cancel')">{{ cancelText }}</button>
        <button class="btn" :class="danger ? 'danger' : 'primary'" @click="$emit('confirm')">
          {{ confirmText }}
        </button>
      </div>
    </div>
  </div>
</template>
