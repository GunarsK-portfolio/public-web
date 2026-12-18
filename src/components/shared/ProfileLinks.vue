<template>
  <ul class="inline-list profile-links">
    <li v-if="profile.email">
      <a :href="`mailto:${profile.email}`">{{ profile.email }}</a>
    </li>
    <li v-for="link in links" :key="link.label">
      <ExternalLink :href="link.href" :data-print="link.href">{{ link.label }}</ExternalLink>
    </li>
    <slot />
  </ul>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import type { Profile } from '../../types/api'
import ExternalLink from './ExternalLink.vue'

// The email, then LinkedIn and GitHub; the slot adds more items
const props = defineProps<{ profile: Profile }>()

const links = computed(() =>
  [
    { label: 'LinkedIn', href: props.profile.linkedin },
    { label: 'GitHub', href: props.profile.github },
  ].filter((link): link is { label: string; href: string } => Boolean(link.href))
)
</script>

<style scoped>
.profile-links {
  column-gap: var(--space-5);
  font-weight: 700;
}
</style>
