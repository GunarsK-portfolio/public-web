<template>
  <div class="app-field">
    <label :for="id" class="app-field__label">{{ label }}</label>
    <component
      :is="type === 'textarea' ? 'textarea' : 'input'"
      v-bind="$attrs"
      :id="id"
      :value="value"
      class="app-field__control"
      :type="type === 'textarea' ? undefined : type"
      :autocomplete="autocomplete"
      :aria-invalid="error ? 'true' : undefined"
      :aria-describedby="error ? errorId : undefined"
      @input="value = ($event.target as HTMLInputElement).value"
    />
    <p v-if="error" :id="errorId" class="app-field__error">{{ error }}</p>
  </div>
</template>

<script setup lang="ts">
import { useId } from 'vue'

defineOptions({ inheritAttrs: false })

withDefaults(
  defineProps<{
    label: string
    type?: 'text' | 'email' | 'textarea'
    error?: string
    autocomplete?: string
  }>(),
  { type: 'text', error: '' }
)

const value = defineModel<string>({ required: true })

const id = useId()
const errorId = `${id}-error`
</script>

<style scoped>
.app-field {
  display: flex;
  flex-direction: column;
  gap: var(--space-1);
}

.app-field__label {
  font-family: var(--font-ui);
}

.app-field__control {
  min-height: var(--control-size);
  padding: var(--space-2) var(--space-3);
  border: var(--border);
  border-radius: var(--radius);
  background: var(--page);
  color: var(--ink);
}

textarea.app-field__control {
  min-height: var(--textarea-height);
  resize: vertical;
}

.app-field__control[aria-invalid='true'] {
  border-color: var(--bad);
}

.app-field__error {
  color: var(--bad);
  font-size: var(--text-sm);
}
</style>
