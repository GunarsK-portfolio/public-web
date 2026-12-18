<template>
  <header class="app-header screen-only">
    <div class="app-header__bar content-column">
      <!-- Never marked current: / shows the resume, which the Resume link marks -->
      <RouterLink v-slot="{ href, navigate }" to="/" custom>
        <a :href="href" class="app-header__name" @click="navigate">{{ SITE_NAME }}</a>
      </RouterLink>
      <nav class="wide-only" aria-label="Main">
        <ul class="app-header__links">
          <li v-for="link in LINKS" :key="link.to">
            <RouterLink :to="link.to" class="app-header__link">{{ link.label }}</RouterLink>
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
        <ul class="app-header__links app-header__links--stacked">
          <li v-for="link in LINKS" :key="link.to">
            <RouterLink :to="link.to" class="app-header__link" @click="menuOpen = false">
              {{ link.label }}
            </RouterLink>
          </li>
        </ul>
      </nav>
    </AppDialog>
  </header>
</template>

<script setup lang="ts">
import { ref } from 'vue'
import { RouterLink } from 'vue-router'
import { MenuOutline, MoonOutline, SunnyOutline } from '@vicons/ionicons5'
import AppButton from './AppButton.vue'
import AppDialog from './AppDialog.vue'
import { SITE_NAME } from '../../composables/useSeoMeta'
import { useTheme } from '../../composables/useTheme'

const LINKS = [
  { to: '/resume', label: 'Resume' },
  { to: '/projects', label: 'Projects' },
  { to: '/miniatures', label: 'Miniatures' },
  { to: '/contact', label: 'Contact' },
]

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

.app-header__name {
  margin-right: auto;
  color: var(--heading);
  font-family: var(--font-ui);
  font-size: var(--text-lg);
  font-weight: 700;
  line-height: var(--leading-tight);
  text-decoration: none;
}

.app-header__links {
  display: flex;
  gap: var(--space-2);
  margin: 0;
  padding: 0;
  list-style: none;
}

.app-header__links--stacked {
  flex-direction: column;
}

.app-header__link {
  display: flex;
  align-items: center;
  min-height: var(--control-size);
  padding: 0 var(--space-2);
  color: var(--ink);
  font-family: var(--font-ui);
  text-decoration: none;
}

.app-header__link:hover,
.app-header__link[aria-current='page'] {
  color: var(--accent);
}

.app-header__link[aria-current='page'] {
  text-decoration: underline;
}
</style>
