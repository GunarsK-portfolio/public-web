<template>
  <header class="app-header screen-only">
    <div class="app-header__bar content-column">
      <!-- Never marked current: / shows the resume, which the Resume link marks -->
      <RouterLink v-slot="{ href, navigate }" to="/" custom>
        <a :href="href" class="heading app-header__name" @click="navigate">{{ SITE.name }}</a>
      </RouterLink>
      <nav class="wide-only" aria-label="Main">
        <ul class="inline-list">
          <li v-for="link in links" :key="link.name">
            <RouterLink :to="{ name: link.name }" class="app-header__link">
              {{ link.title }}
            </RouterLink>
          </li>
        </ul>
      </nav>
      <AppButton
        variant="text"
        :label="theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'"
        @click="toggleTheme"
      >
        <MoonOutline v-if="theme === 'dark'" class="icon" aria-hidden="true" />
        <SunnyOutline v-else class="icon" aria-hidden="true" />
      </AppButton>
      <AppButton
        variant="text"
        class="narrow-only"
        label="Open navigation menu"
        aria-haspopup="dialog"
        @click="menuOpen = true"
      >
        <MenuOutline class="icon" aria-hidden="true" />
      </AppButton>
    </div>

    <AppDialog v-model:open="menuOpen" title="Menu">
      <nav aria-label="Main">
        <ul class="inline-list app-header__menu">
          <li v-for="link in links" :key="link.name">
            <RouterLink
              :to="{ name: link.name }"
              class="app-header__link"
              @click="menuOpen = false"
            >
              {{ link.title }}
            </RouterLink>
          </li>
        </ul>
      </nav>
    </AppDialog>
  </header>
</template>

<script setup lang="ts">
import { ref } from 'vue'
import { RouterLink, useRouter } from 'vue-router'
import { MenuOutline, MoonOutline, SunnyOutline } from '@vicons/ionicons5'
import AppButton from './AppButton.vue'
import AppDialog from './AppDialog.vue'
import { useTheme } from '../../composables/useTheme'
import { SITE } from '../../site'

const router = useRouter()
const links = ['Resume', 'Projects', 'Miniatures', 'Contact'].map((name) => ({
  name,
  title: router.resolve({ name }).meta.title,
}))

const { theme, toggleTheme } = useTheme()
const menuOpen = ref(false)
</script>

<style scoped>
.app-header {
  border-bottom: var(--border-frame);
  background: var(--panel);
}

.app-header__bar {
  display: flex;
  align-items: center;
  gap: var(--space-2);
  padding: var(--space-2) var(--gutter);
}

.app-header__name,
.app-header__link {
  display: flex;
  align-items: center;
  min-height: var(--control-size);
  text-decoration: none;
}

.app-header__name {
  margin-right: auto;
}

.app-header__menu {
  flex-direction: column;
}

/* Unpadded, so the menu's text lines up with the dialog title */
.app-header__menu .app-header__link {
  padding-inline: 0;
}

.app-header__link {
  padding: 0 var(--space-2);
  color: var(--ink);
  font-family: var(--font-ui);
}

.app-header__link:hover,
.app-header__link[aria-current='page'] {
  color: var(--accent);
}

.app-header__link[aria-current='page'] {
  text-decoration: underline;
}
</style>
