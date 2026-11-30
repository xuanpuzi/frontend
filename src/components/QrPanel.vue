<script setup lang="ts">
import { ref, watch } from 'vue'
import QRCode from 'qrcode'

const props = defineProps<{ url: string }>()
const dataUrl = ref('')

watch(
  () => props.url,
  async (url) => {
    if (!url) {
      dataUrl.value = ''
      return
    }
    dataUrl.value = await QRCode.toDataURL(url, {
      width: 360,
      margin: 1,
      errorCorrectionLevel: 'M',
      color: { dark: '#0f172a', light: '#ffffff' }
    })
  },
  { immediate: true }
)
</script>

<template>
  <div class="stack" style="justify-items: center">
    <div class="qr-wrap">
      <img v-if="dataUrl" :src="dataUrl" alt="房间邀请二维码" />
    </div>
    <p class="tiny muted" style="margin: 0; text-align: center">
      用手机系统相机扫码进房（局域网 http 下页面内无法调用摄像头）
    </p>
  </div>
</template>
