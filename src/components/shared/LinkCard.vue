<template>
  <article class="link-card">
    <!-- The image slot takes an <img class="photo"> -->
    <slot name="image" />
    <div class="link-card__body">
      <h2 class="link-card__title">
        <RouterLink :to="to" class="link-card__link">{{ title }}</RouterLink>
      </h2>
      <slot />
    </div>
  </article>
</template>

<script setup lang="ts">
import { RouterLink, type RouteLocationRaw } from 'vue-router'

defineProps<{ to: RouteLocationRaw; title: string }>()
</script>

<style scoped>
.link-card {
  position: relative;
  display: flex;
  flex-direction: column;
  overflow: hidden;
  border: var(--border-frame);
  border-radius: var(--radius);
  background: var(--panel);
}

.link-card:hover {
  border-color: var(--accent);
}

.link-card__body {
  padding: var(--space-4) var(--space-5);
}

.link-card__title {
  margin: 0 0 var(--space-2);
  font-size: var(--text-lg);
}

.link-card__link {
  color: var(--heading);
  text-decoration: none;
}

/* The title's link covers the whole card */
.link-card__link::after {
  content: '';
  position: absolute;
  inset: 0;
}

/* The focus ring goes round the card the link covers */
.link-card:has(.link-card__link:focus-visible) {
  outline: var(--focus-ring);
  outline-offset: var(--focus-offset);
}

.link-card__link:focus-visible {
  outline: none;
}
</style>
