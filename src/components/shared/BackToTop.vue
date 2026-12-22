<template>
  <Transition name="fade">
    <AppButton
      v-show="showButton"
      class="back-to-top screen-only"
      label="Back to top"
      @click="scrollToTop"
    >
      <ArrowUpOutline class="icon" aria-hidden="true" />
    </AppButton>
  </Transition>
</template>

<script setup lang="ts">
import { ref, onMounted, onUnmounted } from 'vue'
import { ArrowUpOutline } from '@vicons/ionicons5'
import AppButton from './AppButton.vue'
import { focusMain } from '../../utils/focus'
import { prefersReducedMotion } from '../../utils/motion'

const showButton = ref(false)

const handleScroll = () => {
  showButton.value = window.scrollY > 300
}

// Focus moves with the view, since the button hides at the top and would leave it on the page body
const scrollToTop = () => {
  window.scrollTo({ top: 0, behavior: prefersReducedMotion() ? 'auto' : 'smooth' })
  focusMain({ preventScroll: true })
}

onMounted(() => {
  window.addEventListener('scroll', handleScroll)
})

onUnmounted(() => {
  window.removeEventListener('scroll', handleScroll)
})
</script>

<style scoped>
.back-to-top {
  position: fixed;
  bottom: var(--space-6);
  right: var(--space-6);
  z-index: var(--layer-float);
}
</style>
