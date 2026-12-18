<template>
  <RouterLink v-if="to" :to="to" :class="classes" :aria-label="label">
    <slot />
  </RouterLink>
  <a
    v-else-if="href"
    :href="href"
    target="_blank"
    rel="noopener noreferrer"
    :class="classes"
    :aria-label="label"
  >
    <slot />
  </a>
  <button
    v-else
    :type="type"
    :class="classes"
    :disabled="disabled || loading"
    :aria-busy="loading || undefined"
    :aria-label="label"
  >
    <span v-if="loading" class="spinner" aria-hidden="true" />
    <slot />
  </button>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { RouterLink, type RouteLocationRaw } from 'vue-router'

const props = withDefaults(
  defineProps<{
    variant?: 'default' | 'main' | 'text'
    // A router link
    to?: RouteLocationRaw
    // An external link, opened in a new tab
    href?: string
    loading?: boolean
    disabled?: boolean
    // Names an icon-only button
    label?: string
    type?: 'button' | 'submit'
  }>(),
  { variant: 'default', type: 'button' }
)

const classes = computed(() => ['app-button', `app-button--${props.variant}`])
</script>

<style scoped>
.app-button {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: var(--space-2);
  min-width: var(--control-size);
  min-height: var(--control-size);
  padding: 0 var(--space-4);
  border: var(--border);
  border-radius: var(--radius);
  background: var(--panel);
  box-shadow: var(--shadow-press);
  color: var(--ink);
  font-family: var(--font-ui);
  font-size: var(--text-md);
  line-height: var(--leading-tight);
  text-decoration: none;
  cursor: pointer;
}

.app-button:hover {
  border-color: var(--accent);
}

.app-button--main {
  border-color: var(--accent);
  background: var(--main);
  color: var(--main-ink);
}

.app-button--text {
  padding: 0 var(--space-2);
  border-color: transparent;
  background: none;
  box-shadow: none;
  color: var(--accent);
}

.app-button--text:hover {
  border-color: transparent;
  text-decoration: underline;
}

.app-button:disabled {
  opacity: 0.55;
  cursor: not-allowed;
}
</style>
