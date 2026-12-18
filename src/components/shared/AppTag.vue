<template>
  <span class="app-tag" :class="`app-tag--${tone}`"><slot /></span>
</template>

<script setup lang="ts">
withDefaults(defineProps<{ tone?: 'default' | 'accent' }>(), { tone: 'default' })
</script>

<style scoped>
.app-tag {
  display: inline-block;
  padding: 0 var(--space-2);
  border: var(--border);
  border-radius: var(--radius);
  color: var(--ink);
  font-size: var(--text-sm);
  line-height: var(--leading);
}

.app-tag--accent {
  border-color: var(--accent);
  color: var(--accent);
}
</style>
