<template>
  <header class="app-header screen-only">
    <div class="app-header__bar content-column">
      <RouterLink to="/" class="heading app-header__name">{{ SITE.name }}</RouterLink>
      <SiteLinks full class="wide-only" />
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
      <SiteLinks full stacked @choose="menuOpen = false" />
    </AppDialog>
  </header>
</template>

<script setup lang="ts">
import { ref, watch } from 'vue'
import { RouterLink, useRoute } from 'vue-router'
import { MenuOutline, MoonOutline, SunnyOutline } from '@vicons/ionicons5'
import AppButton from './AppButton.vue'
import AppDialog from './AppDialog.vue'
import SiteLinks from './SiteLinks.vue'
import { useTheme } from '../../composables/useTheme'
import { SITE } from '../../site'

const { theme, toggleTheme } = useTheme()
const menuOpen = ref(false)

// The browser's Back and Forward choose no link
const route = useRoute()
watch(
  () => route.path,
  () => (menuOpen.value = false)
)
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
  display: flex;
  align-items: center;
  min-height: var(--control-size);
  margin-right: auto;
  text-decoration: none;
}
</style>
