<template>
  <component :is="as" class="app-panel">
    <h2 v-if="title" class="app-panel__title">{{ title }}</h2>
    <slot />
  </component>
</template>

<script setup lang="ts">
withDefaults(defineProps<{ title?: string; as?: string }>(), { as: 'section' })
</script>

<style scoped>
.app-panel {
  padding: var(--space-5) var(--frame-pad);
  border: var(--border-frame);
  border-radius: var(--radius);
  background: var(--panel);
  box-shadow: var(--shadow-frame);
}

.app-panel__title {
  margin: 0 0 var(--space-3);
  font-size: var(--text-lg);
  color: var(--accent);
}
</style>
