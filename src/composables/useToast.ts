import { ref } from 'vue'

type ToastKind = 'success' | 'error'

interface Toast {
  id: number
  kind: ToastKind
  text: string
}

const SUCCESS_MS = 5000

const toasts = ref<Toast[]>([])
let nextId = 0

const dismiss = (id: number) => {
  toasts.value = toasts.value.filter((toast) => toast.id !== id)
}

// A text already showing is not repeated; errors stay until dismissed
const show = (kind: ToastKind, text: string) => {
  if (toasts.value.some((toast) => toast.kind === kind && toast.text === text)) return
  const id = nextId++
  toasts.value.push({ id, kind, text })
  if (kind === 'success') setTimeout(() => dismiss(id), SUCCESS_MS)
}

export const useToast = () => ({
  toasts,
  dismiss,
  success: (text: string) => show('success', text),
  error: (text: string) => show('error', text),
})
