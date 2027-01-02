<template>
  <nav aria-label="Main">
    <ul class="inline-list site-links" :class="{ 'site-links--stacked': stacked }">
      <li v-for="link in links" :key="link.name">
        <!-- Marked on any address of its page, such as one boss's -->
        <RouterLink
          :to="{ name: link.name }"
          class="site-links__link"
          :aria-current="link.name === route.name ? 'page' : undefined"
          @click="emit('choose')"
        >
          {{ link.title }}
        </RouterLink>
      </li>
    </ul>
  </nav>
</template>

<script setup lang="ts">
import { RouterLink, useRoute, useRouter } from 'vue-router'

const props = defineProps<{
  // With the resume and the game too, which the title card has buttons for
  full?: boolean
  // One under another
  stacked?: boolean
}>()

const emit = defineEmits<{ choose: [] }>()

const PAGES = ['Projects', 'Miniatures', 'Bosses', 'Contact']

// Each titled as its page is
const route = useRoute()
const router = useRouter()
const links = (props.full ? ['Resume', ...PAGES, 'Play'] : PAGES).map((name) => ({
  name,
  title: router.resolve({ name }).meta.title,
}))
</script>

<style scoped>
.site-links {
  justify-content: center;
}

.site-links--stacked {
  flex-direction: column;
}

.site-links__link {
  display: flex;
  align-items: center;
  min-height: var(--control-size);
  padding: 0 var(--space-2);
  color: var(--ink);
  font-family: var(--font-ui);
  text-decoration: none;
}

/* Unpadded, so the menu's text lines up with the dialog title */
.site-links--stacked .site-links__link {
  padding-inline: 0;
}

.site-links__link:hover,
.site-links__link[aria-current='page'] {
  color: var(--accent);
}

.site-links__link[aria-current='page'] {
  text-decoration: underline;
}
</style>
