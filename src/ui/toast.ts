import { reactive } from 'vue'

export interface ToastItem {
  id: number
  text: string
  kind: 'info' | 'error' | 'success'
}

const state = reactive<{ items: ToastItem[] }>({ items: [] })
let seq = 1

export function useToast() {
  return {
    items: state.items,
    push(text: string, kind: ToastItem['kind'] = 'info', ttl = 2600) {
      const id = seq++
      state.items.push({ id, text, kind })
      window.setTimeout(() => {
        const index = state.items.findIndex((item) => item.id === id)
        if (index >= 0) state.items.splice(index, 1)
      }, ttl)
    },
    error(text: string) {
      this.push(text, 'error', 3200)
    }
  }
}
