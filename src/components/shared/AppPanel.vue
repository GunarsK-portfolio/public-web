<template>
  <component :is="as" class="frame frame-body">
    <h2 v-if="title" class="app-panel__title">{{ title }}</h2>
    <slot />
  </component>
</template>

<script setup lang="ts">
withDefaults(defineProps<{ title?: string; as?: string }>(), { as: 'section' })
</script>

<style scoped>
.app-panel__title {
  margin-bottom: var(--space-3);
  color: var(--accent);
}
</style>
