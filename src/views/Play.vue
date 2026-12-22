<template>
  <div>
    <div class="play__bar">
      <AppButton
        :variant="failed ? 'main' : 'default'"
        :to="{ name: 'Resume' }"
        @click="updateSave({ plain: true })"
      >
        Plain version
      </AppButton>
    </div>
    <div ref="stage" class="play__stage"></div>
    <Transition name="fade">
      <TitleCard
        v-if="!isStarted"
        v-model:cls="cls"
        :progress="progress"
        :ready="isReady"
        :failed="failed"
        @enter="enter"
      />
    </Transition>
    <p v-if="stats" class="play__stats small-text">{{ stats.loadMs }} ms, {{ stats.fps }} fps</p>
  </div>
</template>

<script setup lang="ts">
import { nextTick, onBeforeUnmount, onMounted, ref, useTemplateRef, watch } from 'vue'
import { useRoute } from 'vue-router'
import TitleCard from '../components/game/TitleCard.vue'
import AppButton from '../components/shared/AppButton.vue'
import { useGameSave } from '../composables/useGameSave'
import { useSeoMeta } from '../composables/useSeoMeta'
import { isHeroClass } from '../game/rules/classes'
import { randomSeed } from '../game/run'
import type { GameHandle, GameStats } from '../game/types'
import { SITE } from '../site'
import { returnFocus } from '../utils/focus'
import { reloadForMissingChunk } from '../utils/missingChunk'
import { prefersReducedMotion } from '../utils/motion'

useSeoMeta({ title: SITE.role })

const { save, updateSave } = useGameSave()

// ?seed= makes a test run, which may name its class too
const { query } = useRoute()
const isTest = 'seed' in query
const cls = ref(isTest && isHeroClass(query.class) ? query.class : save.value.cls)

const stage = useTemplateRef('stage')
const progress = ref(0)
const isReady = ref(false)
const isStarted = ref(false)
const failed = ref(false)
const stats = ref<GameStats>()

let game: GameHandle | undefined

const destroy = () => {
  game?.destroy()
  game = undefined
}

const fail = (error: unknown) => {
  console.error(error)
  // The class picker and "Enter" go away, and the focus may be in them
  const focused = document.activeElement as HTMLElement | null
  failed.value = true
  destroy()
  void nextTick(() => returnFocus(focused))
}

// The card paints first; the engine is by far the page's largest file
const painted = () => new Promise((resolve) => requestAnimationFrame(() => setTimeout(resolve)))

// Nothing while the page reloads for it, or once the visitor has left
const loadEngine = () =>
  import('../game').catch((error: Error) => {
    if (!stage.value || reloadForMissingChunk(error)) return undefined
    throw error
  })

const load = async () => {
  await painted()
  const engine = await loadEngine()
  if (!engine || !stage.value) return
  game = engine.createGame(stage.value, {
    cls: cls.value,
    setting: 'crypt',
    seed: query.seed ? Number(query.seed) : randomSeed(),
    projects: 3,
    reducedMotion: prefersReducedMotion(),
    test: isTest,
    on: {
      progress: (share) => (progress.value = share),
      ready: () => (isReady.value = true),
      error: fail,
      panel: () => {},
      stats: (now) => (stats.value = now),
    },
  })
}

const enter = () => {
  updateSave({ plain: false })
  isStarted.value = true
  game?.start()
}

watch(cls, (chosen) => {
  updateSave({ cls: chosen })
  game?.setClass(chosen)
})

onMounted(() => load().catch(fail))

onBeforeUnmount(destroy)
</script>

<style scoped>
.play__stage {
  position: fixed;
  inset: 0;
  overflow: hidden;
  touch-action: none;
}

.play__bar {
  position: fixed;
  top: var(--space-3);
  right: var(--gutter);
  z-index: var(--layer-float);
}

.play__stats {
  position: fixed;
  right: var(--space-2);
  bottom: var(--space-2);
}
</style>
