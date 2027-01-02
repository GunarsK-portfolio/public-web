<template>
  <div>
    <div class="play__bar">
      <AppButton
        :variant="hasFailed ? 'main' : 'default'"
        :to="{ name: 'Resume' }"
        @click="updateSave({ plain: true })"
      >
        Plain version
      </AppButton>
      <AppButton v-if="isStarted" aria-haspopup="dialog" @click="isMenuOpen = true">Menu</AppButton>
    </div>
    <div ref="stage" class="play__stage"></div>
    <Transition name="fade" mode="out-in">
      <LoadState
        v-if="boss && !isStarted && !hasFailed"
        loading
        error=""
        label="the fight"
        class="play__wait"
      />
      <TitleCard
        v-else-if="!isStarted"
        v-model:cls="cls"
        v-model:setting="place"
        :progress="progress"
        :ready="isReady"
        :failed="hasFailed"
        @enter="enter"
      />
      <GameHud v-else :cls="cls" v-bind="hud" :paused="isPaused" @use="(id) => game?.use(id)" />
    </Transition>
    <AppDialog v-model:open="isMenuOpen" title="Menu">
      <ul class="inline-list">
        <li><AppButton variant="main" @click="newRun">New run</AppButton></li>
        <li>
          <AppButton @click="sound = !sound">
            {{ sound ? 'Turn sound off' : 'Turn sound on' }}
          </AppButton>
        </li>
      </ul>
    </AppDialog>
    <AppDialog :open="isDead" title="You died" @update:open="rise">
      <ul class="inline-list">
        <li><AppButton variant="main" @click="rise">Rise again</AppButton></li>
        <li><AppButton @click="newRun">New run</AppButton></li>
      </ul>
    </AppDialog>
    <PortfolioPanel
      v-if="panel"
      :content="panel.content"
      :project="panel.project"
      @close="panel = undefined"
      @new-run="newRun"
    />
    <FigurePanel v-if="figure" :boss="figure" @close="figure = undefined" />
    <p v-if="stats" class="play__stats small-text">{{ stats.loadMs }} ms, {{ stats.fps }} fps</p>
  </div>
</template>

<script setup lang="ts">
import {
  computed,
  defineAsyncComponent,
  nextTick,
  onBeforeUnmount,
  onMounted,
  ref,
  shallowReactive,
  shallowRef,
  useTemplateRef,
  watch,
} from 'vue'
import { useRoute, useRouter } from 'vue-router'
import GameHud from '../components/game/GameHud.vue'
import TitleCard from '../components/game/TitleCard.vue'
import AppButton from '../components/shared/AppButton.vue'
import AppDialog from '../components/shared/AppDialog.vue'
import LoadState from '../components/shared/LoadState.vue'
import { useGameSave } from '../composables/useGameSave'
import { featuredOf, usePortfolioContent } from '../composables/usePortfolioContent'
import { useSeoMeta } from '../composables/useSeoMeta'
import { useToast } from '../composables/useToast'
import { isHeroClass } from '../game/rules/classes'
import { randomSeed, rollSetting, startSetting } from '../game/run'
import type { GameHandle, GameStats, HudView } from '../game/types'
import { isBossKind, type BossKind } from '../game/world/bosses'
import { MOST_CHESTS, type PanelId } from '../game/world/level'
import type { SettingId } from '../game/world/settings'
import { SITE } from '../site'
import { focusMain, returnFocus } from '../utils/focus'
import { reloadForMissingChunk } from '../utils/missingChunk'
import { prefersReducedMotion } from '../utils/motion'

useSeoMeta({ title: SITE.role })

const { save, updateSave, winFigure } = useGameSave()
const toast = useToast()
// All of it, so a panel opens at once
const { projects } = usePortfolioContent()

// ?seed= makes a test run, which may name its class and its place too, and never rolls one
const { query } = useRoute()
const router = useRouter()
const isTest = 'seed' in query
const cls = ref(isTest && isHeroClass(query.class) ? query.class : save.value.cls)

// ?fight= starts in front of that boss without the title card, in a place that has it
const boss = ref(isBossKind(query.fight) ? query.fight : undefined)

// The level in front of him, in another place than on his last visit
let seed = query.seed ? Number(query.seed) : randomSeed()
const setting = ref(
  startSetting({
    boss: boss.value,
    isTest,
    asked: query.setting,
    last: save.value.setting,
  })
)
if (!isTest && !boss.value) updateSave({ setting: setting.value })

const stage = useTemplateRef('stage')
const progress = ref(0)
const isReady = ref(false)
const isStarted = ref(false)
const isMenuOpen = ref(false)
const isDead = ref(false)
const panel = shallowRef<{ content: PanelId; project?: number | undefined }>()
// Of this boss, just picked up
const figure = ref<BossKind>()
const hasFailed = ref(false)
const stats = ref<GameStats>()
const hud = shallowReactive<HudView>({ refusals: 0 })

let game: GameHandle | undefined

const destroy = () => {
  game?.destroy()
  game = undefined
}

const fail = (error: unknown) => {
  console.error(error)
  // The pickers and "Enter" go away, and the focus may be in them
  const focused = document.activeElement as HTMLElement | null
  hasFailed.value = true
  destroy()
  void nextTick(() => returnFocus(focused))
}

// The card paints first; the engine is by far the page's largest file
const painted = () => new Promise((resolve) => requestAnimationFrame(() => setTimeout(resolve)))

// The markdown parser and the sanitizer would hold up the card, so the panels load beside the engine
const loadPanel = () => import('../components/game/PortfolioPanel.vue')
const loadFigure = () => import('../components/game/FigurePanel.vue')
const PortfolioPanel = defineAsyncComponent(loadPanel)
const FigurePanel = defineAsyncComponent(loadFigure)

// Nothing while the page reloads for it, or once the visitor has left
const loadEngine = () =>
  Promise.all([import('../game'), loadPanel(), loadFigure()]).then(
    ([engine]) => engine,
    (error: Error) => {
      if (!stage.value || reloadForMissingChunk(error)) return undefined
      throw error
    }
  )

// A chest for each project, so the level waits for the answer; all of them when there is none
const countChests = async () => {
  if (projects.loading.value) await projects.load()
  return projects.data.value ? featuredOf(projects.data.value).length : MOST_CHESTS
}

const load = async () => {
  await painted()
  const [engine, chests] = await Promise.all([loadEngine(), countChests()])
  if (!engine || !stage.value) return
  game = engine.createGame(stage.value, {
    cls: cls.value,
    setting: setting.value,
    seed,
    boss: boss.value,
    projects: chests,
    reducedMotion: prefersReducedMotion(),
    sound: save.value.sound,
    test: isTest,
    on: {
      progress: (share) => (progress.value = share),
      ready: () => {
        isReady.value = true
        if (boss.value) start()
      },
      // The files of a boss come with its level, and a release may have taken them away since
      error: (error) => {
        if (!reloadForMissingChunk(error)) fail(error)
      },
      hud: (now) => (hud.vitals = now),
      map: (now) => (hud.map = now),
      target: (now) => (hud.target = now),
      banner: (now) => (hud.banner = now),
      toast: (kind, text) => toast[kind](text),
      panel: (content, project) => (panel.value = { content, project }),
      figure: (won) => {
        winFigure(won)
        figure.value = won
      },
      refused: () => hud.refusals++,
      died: () => (isDead.value = true),
      stats: (now) => (stats.value = now),
    },
  })
}

const start = () => {
  isStarted.value = true
  game?.start()
}

const enter = () => {
  updateSave({ plain: false })
  start()
}

// However the dialog closes but for a new run
const rise = () => {
  isDead.value = false
  game?.rise()
}

// Another level; a game still on its way takes the newest
const goTo = (newSeed: number, newSetting: SettingId) => {
  if (newSetting !== setting.value) updateSave({ setting: newSetting })
  seed = newSeed
  setting.value = newSetting
  isReady.value = false
  game?.newRun(seed, newSetting)
}
const place = computed({ get: () => setting.value, set: (picked) => goTo(seed, picked) })

// Back to the title card, in front of another level
const newRun = () => {
  isMenuOpen.value = false
  isDead.value = false
  panel.value = undefined
  isStarted.value = false
  // Else a reload would start the fight again
  if (boss.value) void router.replace({ query: { ...query, fight: undefined } })
  boss.value = undefined
  // The new level tells of an object, and its first room, only once there is one
  hud.target = undefined
  hud.banner = undefined
  toast.clearPassing()
  goTo(randomSeed(), isTest ? setting.value : rollSetting(setting.value))
  // The dialog may have handed it back to the HUD, which goes away
  void nextTick(() => focusMain())
}

const sound = computed({
  get: () => save.value.sound,
  set: (isOn) => updateSave({ sound: isOn }),
})
// Another tab's choice comes in with any save, so the game follows what is saved
watch(sound, (isOn) => game?.setSound(isOn))

watch(cls, (chosen) => {
  updateSave({ cls: chosen })
  game?.setClass(chosen)
})

// An open dialog means paused
const isPaused = computed(() =>
  Boolean(isMenuOpen.value || isDead.value || panel.value || figure.value)
)
watch(isPaused, (isNow) => (isNow ? game?.pause() : game?.resume()))

onMounted(() => load().catch(fail))

onBeforeUnmount(() => {
  destroy()
  toast.clearPassing()
})
</script>

<style scoped>
.play__stage {
  position: fixed;
  inset: 0;
  overflow: hidden;
  touch-action: none;
}

/* Over the canvas as it loads, and out of the way of the first presses as it fades */
.play__wait {
  position: relative;
  display: grid;
  place-items: center;
  min-height: 100dvh;
  pointer-events: none;
}

.play__bar {
  position: fixed;
  top: var(--bar-top);
  right: var(--gutter);
  z-index: var(--layer-float);
  display: flex;
  flex-wrap: wrap;
  justify-content: flex-end;
  gap: var(--space-2);
  max-width: calc(100% - 2 * var(--gutter));
}

.play__stats {
  position: fixed;
  pointer-events: none;
  top: 50%;
  left: var(--space-2);
}
</style>
