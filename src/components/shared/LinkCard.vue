<template>
  <article class="link-card">
    <!-- The title names the photo -->
    <img v-if="image" class="photo" :src="image" alt="" width="400" height="300" loading="lazy" />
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

defineProps<{ to: RouteLocationRaw; title: string; image?: string | undefined }>()
</script>

<style scoped>
.link-card {
  position: relative;
  display: flex;
  flex-direction: column;
  height: 100%;
  overflow: hidden;
  border: var(--border-frame);
  border-radius: var(--radius);
  background: var(--panel);
}

.link-card:hover {
  border-color: var(--accent);
}

.link-card__body {
  display: flex;
  flex-direction: column;
  gap: var(--space-2);
  padding: var(--space-5) var(--frame-pad);
}

.link-card__title {
  margin: 0;
  font-size: var(--text-lg);
}

.link-card__body > :slotted(p) {
  margin: 0;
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
