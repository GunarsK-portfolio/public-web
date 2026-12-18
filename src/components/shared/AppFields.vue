<template>
  <dl v-if="shown.length" class="app-fields">
    <div v-for="field in shown" :key="field.label">
      <dt>{{ field.label }}</dt>
      <dd>{{ field.value }}</dd>
    </div>
  </dl>
</template>

<script setup lang="ts">
import { computed } from 'vue'

// Short label and value pairs, each in its own box
const props = defineProps<{ fields: { label: string; value?: string | number | undefined }[] }>()

// A field without a value leaves no label behind
const shown = computed(() => props.fields.filter((field) => field.value))
</script>

<style scoped>
.app-fields {
  display: flex;
  flex-wrap: wrap;
  gap: var(--space-3);
  margin: 0;
}

.app-fields > div {
  flex: 1 1 auto;
  padding: var(--space-2) var(--space-3);
  border: var(--border);
  border-color: var(--line);
  border-radius: var(--radius);
}

.app-fields dt {
  color: var(--dim);
  font-size: var(--text-sm);
}

.app-fields dd {
  margin: 0;
  font-weight: 700;
}
</style>
