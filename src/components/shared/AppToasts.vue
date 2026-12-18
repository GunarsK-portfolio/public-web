<template>
  <div class="app-toasts screen-only">
    <div v-for="region in REGIONS" :key="region.kind" :role="region.role">
      <div
        v-for="toast in toasts.filter((item) => item.kind === region.kind)"
        :key="toast.id"
        class="app-toast"
        :class="`app-toast--${toast.kind}`"
      >
        <span>{{ toast.text }}</span>
        <AppButton variant="text" label="Dismiss" @click="dismiss(toast.id)">
          <CloseOutline class="icon" aria-hidden="true" />
        </AppButton>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { CloseOutline } from '@vicons/ionicons5'
import { useToast } from '../../composables/useToast'
import AppButton from './AppButton.vue'

// Live regions stay mounted, so screen readers announce what is added to them
const REGIONS = [
  { kind: 'success', role: 'status' },
  { kind: 'error', role: 'alert' },
] as const

const { toasts, dismiss } = useToast()
</script>

<style scoped>
.app-toasts {
  position: fixed;
  bottom: var(--space-5);
  left: 50%;
  z-index: var(--layer-toasts);
  width: min(560px, 92vw);
  transform: translateX(-50%);
}

.app-toast {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--space-3);
  margin-top: var(--space-2);
  padding: var(--space-2) var(--space-2) var(--space-2) var(--space-4);
  border: var(--border);
  border-radius: var(--radius);
  background: var(--page);
  color: var(--ink);
}

.app-toast--success {
  border-color: var(--good);
}

.app-toast--error {
  border-color: var(--bad);
}
</style>
