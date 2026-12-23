<template>
  <div class="title-banner" role="status">
    <Transition name="fade">
      <div v-if="shown && !paused">
        <p class="heading title-banner__title">{{ shown.title }}</p>
        <p v-if="shown.about" class="heading title-banner__about">{{ shown.about }}</p>
      </div>
    </Transition>
  </div>
</template>

<script setup lang="ts">
import { ref, watch } from 'vue'
import { useTimer } from '../../composables/useTimer'
import { BANNER_SECONDS, type Titled } from '../../game/types'

const props = defineProps<{
  banner: Titled | undefined
  // A dialog covers it
  paused: boolean
}>()

const SHOWN_MS = BANNER_SECONDS * 1000
// One covered sooner than this shows again after the dialog
const READ_MS = 700

const shown = ref<Titled>()
let shownAt = 0
const { start, stop } = useTimer(() => (shown.value = undefined), SHOWN_MS)

const show = (banner: Titled | undefined) => {
  stop()
  shown.value = banner
  shownAt = performance.now()
  if (!props.paused) start()
}

watch(() => props.banner, show, { immediate: true })
watch(
  () => props.paused,
  (isPaused) => {
    const isRead = isPaused && performance.now() - shownAt > READ_MS
    show(isRead ? undefined : shown.value)
  }
)
</script>

<style scoped>
.title-banner {
  text-align: center;
  text-shadow: var(--shadow-text);
}

.title-banner__title {
  font-size: var(--text-2xl);
}

.title-banner__about {
  color: var(--accent);
}
</style>
