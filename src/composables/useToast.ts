import { ref } from 'vue'

// Each kind, and the role that has a screen reader announce it
export const TOAST_ROLES = { success: 'status', info: 'status', error: 'alert' } as const
type ToastKind = keyof typeof TOAST_ROLES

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

// Takes away an error that is no longer true
const clear = (text: string) => {
  toasts.value = toasts.value.filter((toast) => toast.text !== text)
}

const lasting = () => toasts.value.filter((toast) => toast.kind === 'error')

// Takes away what would pass by itself
const clearPassing = () => {
  toasts.value = lasting()
}

// Takes the place of every passing text and of itself; an error stays until dismissed or cleared
const show = (kind: ToastKind, text: string) => {
  const id = nextId++
  const staying = lasting().filter((toast) => toast.text !== text)
  toasts.value = [...staying, { id, kind, text }]
  if (kind !== 'error') setTimeout(() => dismiss(id), SHOWN_MS)
}

export const useToast = () => ({
  toasts,
  dismiss,
  clear,
  clearPassing,
  success: (text: string) => show('success', text),
  info: (text: string) => show('info', text),
  error: (text: string) => show('error', text),
})
