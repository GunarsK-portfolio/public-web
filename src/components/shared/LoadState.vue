<template>
  <div ref="root">
    <div v-if="loading" class="load-state" role="status">
      <span class="spinner load-state__spinner" aria-hidden="true" />
      <span class="visually-hidden">Loading {{ label }}</span>
    </div>
    <div v-else-if="error" class="load-state" role="alert">
      <p class="heading">Could not load {{ label }}</p>
      <p class="load-state__reason">{{ error }}</p>
      <AppButton @click="retry">Try again</AppButton>
    </div>
    <slot v-else />
  </div>
</template>

<script setup lang="ts">
import { useTemplateRef } from 'vue'
import { focusRegion } from '../../utils/focus'
import AppButton from './AppButton.vue'

defineProps<{
  loading: boolean
  // The failure to show where the content would be
  error: string
  // What loads, in a sentence: "projects"
  label: string
}>()

const emit = defineEmits<{ retry: [] }>()

const root = useTemplateRef<HTMLElement>('root')

// The button goes as its content reloads, so focus waits on the content's place instead of falling to the page
const retry = () => {
  if (root.value) focusRegion(root.value, { preventScroll: true })
  emit('retry')
}
</script>

<style scoped>
.load-state {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: var(--space-3);
  padding: var(--space-7) var(--space-4);
  text-align: center;
}

.load-state__spinner {
  color: var(--accent);
  font-size: var(--text-xl);
}

.load-state__reason {
  color: var(--dim);
}
</style>
