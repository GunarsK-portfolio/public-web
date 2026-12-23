import { onBeforeUnmount } from 'vue'

// Each start begins it anew, and it ends with the component
export function useTimer(act: () => void, ms: number) {
  let timer: number | undefined
  const stop = () => window.clearTimeout(timer)
  const start = () => {
    stop()
    timer = window.setTimeout(act, ms)
  }
  onBeforeUnmount(stop)
  return { start, stop }
}
