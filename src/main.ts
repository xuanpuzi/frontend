import { createApp } from 'vue'
import { createPinia } from 'pinia'
import App from './App.vue'
import { router } from './router'
import { bindSocketEvents } from './net/bindings'
import './styles/global.css'

const app = createApp(App)
const pinia = createPinia()

app.use(pinia)
app.use(router)

// 协议分发只在这里绑定一次，页面切换不重建连接（PRD 4.1）
bindSocketEvents(pinia)

app.mount('#app')
