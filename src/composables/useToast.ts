import { ref } from 'vue'

type ToastKind = 'success' | 'info' | 'error'

interface Toast {
  id: number
  kind: ToastKind
  text: string
}

const SHOWN_MS = 5000

const toasts = ref<Toast[]>([])
let nextId = 0

const dismiss = (id: number) => {
  toasts.value = toasts.value.filter((toast) => toast.id !== id)
}

// Takes the place of every passing text and of itself; an error stays until dismissed or until a success makes it untrue
const show = (kind: ToastKind, text: string) => {
  const id = nextId++
  const staying = toasts.value.filter(
    (toast) => kind !== 'success' && toast.kind === 'error' && toast.text !== text
  )
  toasts.value = [...staying, { id, kind, text }]
  if (kind !== 'error') setTimeout(() => dismiss(id), SHOWN_MS)
}

export const useToast = () => ({
  toasts,
  dismiss,
  success: (text: string) => show('success', text),
  info: (text: string) => show('info', text),
  error: (text: string) => show('error', text),
})
