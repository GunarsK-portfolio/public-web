<template>
  <div v-if="loading" class="load-state" role="status">
    <span class="spinner load-state__spinner" aria-hidden="true" />
    <span class="visually-hidden">Loading {{ label }}</span>
  </div>
  <div v-else-if="error" class="load-state" role="alert">
    <p class="load-state__title">Couldn't load {{ label }}</p>
    <p class="load-state__reason">{{ error }}</p>
    <AppButton @click="$emit('retry')">Try again</AppButton>
  </div>
  <slot v-else />
</template>

<script setup lang="ts">
import AppButton from './AppButton.vue'

defineProps<{
  loading: boolean
  // The failure to show where the content would be
  error: string
  // What loads, in a sentence: "projects"
  label: string
}>()

defineEmits<{ retry: [] }>()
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

.load-state__title {
  margin: 0;
  font-family: var(--font-ui);
  font-size: var(--text-lg);
  color: var(--heading);
}

.load-state__reason {
  margin: 0;
  color: var(--dim);
}
</style>
