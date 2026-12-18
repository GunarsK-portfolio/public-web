<template>
  <div class="app">
    <a class="skip-link screen-only" href="#main" @click.prevent="focusMain()">Skip to content</a>
    <AppHeader />
    <AppToasts />
    <main id="main" class="app__main content-column">
      <RouterView />
    </main>
    <BackToTop />
  </div>
</template>

<script setup lang="ts">
import { RouterView, START_LOCATION, useRouter } from 'vue-router'
import AppHeader from './components/shared/AppHeader.vue'
import AppToasts from './components/shared/AppToasts.vue'
import BackToTop from './components/shared/BackToTop.vue'
import { focusMain } from './utils/focus'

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
  /* Room for the last content to scroll clear of the back-to-top button */
  padding-bottom: calc(var(--control-size) + var(--space-6));
}

/* Focus lands here on every page change, so a ring would frame the whole page each time */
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
