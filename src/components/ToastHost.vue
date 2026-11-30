<script setup lang="ts">
import { useToast } from '../ui/toast'

const { items } = useToast()
</script>

<template>
  <div class="toast-host">
    <div v-for="item in items" :key="item.id" class="toast" :class="item.kind">
      {{ item.text }}
    </div>
  </div>
</template>
