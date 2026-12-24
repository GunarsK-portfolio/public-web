<template>
  <fieldset class="choice-group">
    <legend class="visually-hidden">{{ label }}</legend>
    <label v-for="option in options" :key="option.value" class="box choice-group__option">
      <input
        v-model="value"
        type="radio"
        class="visually-hidden"
        :name="name"
        :value="option.value"
      />
      <span class="heading choice-group__name">{{ option.name }}</span>
      <span v-if="option.text" class="small-text">{{ option.text }}</span>
    </label>
  </fieldset>
</template>

<script setup lang="ts" generic="T extends string">
import { useId } from 'vue'

// One of a few, each with a line about it if there is one
defineProps<{ label: string; options: { value: T; name: string; text?: string }[] }>()

const value = defineModel<T>({ required: true })

const name = useId()
</script>

<style scoped>
.choice-group {
  display: flex;
  flex-wrap: wrap;
  justify-content: center;
  gap: var(--space-3);
  min-width: 0;
  margin: 0;
  padding: 0;
  border: none;
}

.choice-group__option {
  /* Holds the hidden radio, so focusing it scrolls to its own option */
  position: relative;
  display: flex;
  flex: 1 1 var(--choice-width);
  flex-direction: column;
  gap: var(--space-1);
  padding: var(--space-2);
  background: var(--panel);
  text-align: left;
  cursor: pointer;
}

.choice-group__option:hover,
.choice-group__option:has(:checked) {
  border-color: var(--accent);
}

.choice-group__option:has(:checked) {
  box-shadow: var(--shadow-chosen);
}

.choice-group__option:has(:checked) .choice-group__name {
  color: var(--accent);
}

.choice-group__option:has(:focus-visible) {
  outline: var(--focus-ring);
  outline-offset: var(--focus-offset);
}
</style>
