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
import { hasValue } from '../../utils/fields'

// Short label and value pairs, each in its own box
const props = defineProps<{ fields: { label: string; value?: string | number | undefined }[] }>()

const shown = computed(() => props.fields.filter(hasValue))
</script>

<style scoped>
.app-fields {
  display: flex;
  flex-wrap: wrap;
  gap: var(--space-3);
}

.app-fields > div {
  flex: 1 1 auto;
  padding: var(--space-2) var(--space-3);
  border: var(--border-line);
  border-radius: var(--radius);
}

.app-fields dt {
  color: var(--dim);
  font-size: var(--text-sm);
}

.app-fields dd {
  font-weight: 700;
}
</style>
