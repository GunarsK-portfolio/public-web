<template>
  <article class="link-card frame">
    <!-- The title names the photo -->
    <img
      v-if="image"
      class="photo"
      :src="addSourceToFileUrl(image)"
      alt=""
      width="400"
      height="300"
      loading="lazy"
    />
    <div class="link-card__body frame-body">
      <h2>
        <RouterLink :to="to" class="link-card__link">{{ title }}</RouterLink>
      </h2>
      <slot />
    </div>
  </article>
</template>

<script setup lang="ts">
import { RouterLink, type RouteLocationRaw } from 'vue-router'
import { addSourceToFileUrl } from '../../utils/fileUrl'

defineProps<{ to: RouteLocationRaw; title: string; image?: string | undefined }>()
</script>

<style scoped>
.link-card {
  position: relative;
  display: flex;
  flex-direction: column;
  height: 100%;
  overflow: hidden;
}

.link-card:hover {
  border-color: var(--accent);
}

/* Inside the frame's inner line, which the photo would otherwise cover */
.link-card > .photo {
  width: calc(100% - 2 * var(--border-width));
  margin: var(--border-width) var(--border-width) 0;
}

.link-card__body {
  display: flex;
  flex-direction: column;
  gap: var(--space-2);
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
