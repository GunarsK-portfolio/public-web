<template>
  <div class="app" :class="{ 'app--game': isGame }">
    <template v-if="!isGame">
      <a class="box skip-link screen-only" href="#main" @click.prevent="focusMain()">
        Skip to content
      </a>
      <AppHeader />
    </template>
    <AppToasts />
    <main id="main" class="app__main" :class="{ 'app__main--page content-column': !isGame }">
      <RouterView />
    </main>
    <BackToTop v-if="!isGame" />
  </div>
</template>

<script setup lang="ts">
import { computed, nextTick, watch } from 'vue'
import { RouterView, START_LOCATION, useRoute, useRouter } from 'vue-router'
import AppHeader from './components/shared/AppHeader.vue'
import AppToasts from './components/shared/AppToasts.vue'
import BackToTop from './components/shared/BackToTop.vue'
import { useTheme } from './composables/useTheme'
import { focusMain } from './utils/focus'

// The game fills the window and is always dark
const route = useRoute()
const isGame = computed(() => route.name === 'Play')
watch(isGame, useTheme().setAlwaysDark, { immediate: true })

// A new page starts reading at its content, not at the header
useRouter().afterEach((to, from, failure) => {
  if (failure || from === START_LOCATION || to.path === from.path) return
  // Once the old page is gone: a dialog left open on it would block the focus
  void nextTick(() => focusMain({ preventScroll: true }))
})
</script>

<style scoped>
.app {
  --toasts-top: var(--space-5);

  display: flex;
  flex-direction: column;
  min-height: 100dvh;
}

.app--game {
  --toasts-top: var(--below-bar);
}

/* Fills the window, so content arriving under the spinner moves nothing below it */
.app__main {
  flex: 1;
}

.app__main--page {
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
  background: var(--panel);
  font-family: var(--font-ui);
  transform: translateY(-200%);
}

.skip-link:focus {
  transform: none;
}
</style>
