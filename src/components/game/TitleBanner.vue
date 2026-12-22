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
import { onBeforeUnmount, ref, watch } from 'vue'
import type { Titled } from '../../game/types'

const props = defineProps<{
  card: Titled | undefined
  // A dialog covers it
  paused: boolean
}>()

const SHOWN_MS = 2200
// A card covered sooner than this shows again after the dialog
const READ_MS = 700

const shown = ref<Titled>()
let shownAt = 0
let timer: number | undefined

const stop = () => window.clearTimeout(timer)

const show = (card: Titled | undefined) => {
  stop()
  shown.value = card
  shownAt = performance.now()
  if (!props.paused) timer = window.setTimeout(() => (shown.value = undefined), SHOWN_MS)
}

watch(() => props.card, show, { immediate: true })
watch(
  () => props.paused,
  (isPaused) => {
    const isRead = isPaused && performance.now() - shownAt > READ_MS
    show(isRead ? undefined : shown.value)
  }
)

onBeforeUnmount(stop)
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
