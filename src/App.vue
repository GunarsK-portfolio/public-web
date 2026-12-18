<template>
  <div class="app">
    <a class="skip-link screen-only" href="#main" @click.prevent="focusMain()">Skip to content</a>
    <AppHeader />
    <main id="main" ref="main" class="app__main content-column">
      <n-config-provider
        :theme="theme === 'dark' ? darkTheme : null"
        :theme-overrides="theme === 'dark' ? darkOverrides : lightOverrides"
      >
        <router-view />
      </n-config-provider>
    </main>
    <BackToTop />
    <AppToasts />
  </div>
</template>

<script setup lang="ts">
import { useTemplateRef } from 'vue'
import { START_LOCATION, useRouter } from 'vue-router'
import { NConfigProvider, darkTheme } from 'naive-ui'
import AppHeader from './components/shared/AppHeader.vue'
import AppToasts from './components/shared/AppToasts.vue'
import BackToTop from './components/shared/BackToTop.vue'
import { useTheme } from './composables/useTheme'
import { lightOverrides, darkOverrides } from './themes/portfolio'

const { theme } = useTheme()
const main = useTemplateRef<HTMLElement>('main')

// Focusable only while focused from here, so a click in the content keeps Tab going from the click
const focusMain = (options?: FocusOptions) => {
  const element = main.value
  if (!element) return
  element.tabIndex = -1
  element.addEventListener('blur', () => element.removeAttribute('tabindex'), { once: true })
  element.focus(options)
}

// A new page starts reading at its content, not at the header
useRouter().afterEach((to, from, failure) => {
  if (failure || from === START_LOCATION || to.path === from.path) return
  focusMain({ preventScroll: true })
})
</script>

<style scoped>
.app {
  display: flex;
  flex-direction: column;
  min-height: 100vh;
}

/* Fills the window, so content arriving under the spinner moves nothing below it */
.app__main {
  flex: 1;
}

.app__main:focus {
  outline: none;
}

.skip-link {
  position: absolute;
  top: var(--space-2);
  left: var(--space-2);
  padding: var(--space-2) var(--space-4);
  border: var(--border);
  border-radius: var(--radius);
  background: var(--panel);
  color: var(--ink);
  font-family: var(--font-ui);
  transform: translateY(-200%);
}

.skip-link:focus {
  transform: none;
}
</style>
