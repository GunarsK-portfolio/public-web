<template>
  <span
    class="app-tooltip"
    @mouseenter="hovered = true"
    @mouseleave="hovered = false"
    @focusin="focused = true"
    @focusout="focused = false"
  >
    <slot :describedby="tipId" />
    <span v-show="shown" :id="tipId" role="tooltip" class="app-tooltip__tip">
      <span class="app-tooltip__text">{{ text }}</span>
    </span>
  </span>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, ref, useId, watch } from 'vue'

defineProps<{ text: string }>()

const tipId = useId()
const hovered = ref(false)
const focused = ref(false)
const dismissed = ref(false)

// Hover and focus each keep it open; Esc anywhere hides it until both have left (WCAG 1.4.13)
const active = computed(() => hovered.value || focused.value)
const shown = computed(() => active.value && !dismissed.value)

watch(active, (isActive) => {
  if (!isActive) dismissed.value = false
})

const onKeydown = (event: KeyboardEvent) => {
  if (event.key === 'Escape') dismissed.value = true
}

watch(shown, (isShown) => {
  if (isShown) document.addEventListener('keydown', onKeydown)
  else document.removeEventListener('keydown', onKeydown)
})
onBeforeUnmount(() => document.removeEventListener('keydown', onKeydown))
</script>

<style scoped>
.app-tooltip {
  position: relative;
  display: inline-flex;
}

/* Its padding bridges the gap to the trigger, so the pointer can move onto the text */
.app-tooltip__tip {
  position: absolute;
  bottom: 100%;
  left: 50%;
  z-index: var(--layer-tooltip);
  width: max-content;
  max-width: 16rem;
  padding-bottom: var(--space-2);
  transform: translateX(-50%);
}

.app-tooltip__text {
  display: block;
  padding: var(--space-2) var(--space-3);
  border: var(--border);
  border-radius: var(--radius);
  background: var(--page);
  color: var(--ink);
  font-size: var(--text-sm);
}
</style>
