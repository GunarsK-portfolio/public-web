<template>
  <section class="frame">
    <!-- As dark as the dungeon in either theme -->
    <div class="sprite-stage__view frame-top" data-theme="dark">
      <LoadState
        :loading="isLacking && !error"
        :error="isLacking ? error : ''"
        label="the animations"
        @retry="load"
      >
        <canvas
          ref="canvas"
          class="sprite-stage__canvas"
          role="img"
          :aria-label="MONSTERS[kind].name"
          @pointerdown.left="grab"
          @pointermove="drag"
          @lostpointercapture="letGo"
        ></canvas>
      </LoadState>
    </div>
    <div class="frame-body stack">
      <div class="inline-list" role="group" aria-label="Animation">
        <AppButton
          v-for="id in Object.keys(MONSTER_SHEETS[kind].meta.anims)"
          :key="id"
          :aria-pressed="id === animation"
          @click="play(id)"
        >
          {{ nameOf(kind, id) }}
        </AppButton>
      </div>
      <div class="inline-list">
        <AppButton label="Turn left" @click="turn(-1)">
          <ArrowUndoOutline class="icon" aria-hidden="true" />
        </AppButton>
        <AppButton :label="isPaused ? 'Play' : 'Pause'" @click="isPaused ? resume() : pause()">
          <PlayOutline v-if="isPaused" class="icon" aria-hidden="true" />
          <PauseOutline v-else class="icon" aria-hidden="true" />
        </AppButton>
        <AppButton label="Turn right" @click="turn(1)">
          <ArrowRedoOutline class="icon" aria-hidden="true" />
        </AppButton>
      </div>
    </div>
  </section>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, ref, shallowRef, useTemplateRef, watch } from 'vue'
import { ArrowRedoOutline, ArrowUndoOutline, PauseOutline, PlayOutline } from '@vicons/ionicons5'
import AppButton from '../shared/AppButton.vue'
import LoadState from '../shared/LoadState.vue'
import { UNREACHABLE } from '../../composables/useApiData'
import { penFor } from '../../game/art/px'
import { MONSTER_SHEETS } from '../../game/art/sheets'
import { Turntable } from '../../game/art/turntable'
import { nameOf } from '../../game/rules/bosses'
import { MONSTERS } from '../../game/rules/monsters'
import type { BossKind } from '../../game/world/bosses'
import { prefersReducedMotion } from '../../utils/motion'

const props = defineProps<{
  // One for each boss: the page keys it by this
  kind: BossKind
  // Something else loads first
  waits: boolean
}>()

// All its files are there, or one of them failed
const emit = defineEmits<{ settled: [] }>()

// Seconds from one turn by itself to the next, and of a step at most, longer than any picture stays
const TURNS = 1.6
const LONGEST = 2
// Pixels of a drag that turn it by one step
const DRAG = 40
// More pixels than this to one of the page's nobody sees
const SHARPEST = 3

// Where nothing may move by itself, what is asked for plays once
const isStill = prefersReducedMotion()
const table = new Turntable(props.kind, isStill)
const files = shallowRef<HTMLImageElement[]>([])
const error = ref('')
const animation = ref('idle')
const isPaused = ref(isStill)
const isLacking = computed(() => files.value.length < table.filesFor(animation.value))
const canvas = useTemplateRef('canvas')

// Until it turns by itself; never once the visitor has turned it
let turnsIn = isStill ? Infinity : TURNS
let last = 0
let timer: number | undefined
let request = 0
let hasLeft = false
// Whether the canvas is in sight
let isSeen = false
// Where a drag has turned it last
let held: number | undefined

const load = async () => {
  error.value = ''
  try {
    for (const url of table.urls.slice(files.value.length)) {
      const image = new Image()
      image.src = url
      await image.decode()
      if (hasLeft) return
      files.value = [...files.value, image]
    }
  } catch {
    error.value = UNREACHABLE
  }
  emit('settled')
}

const draw = () => {
  const element = canvas.value
  if (!element) return
  const ratio = Math.min(SHARPEST, window.devicePixelRatio)
  const [width, height] = [element.clientWidth * ratio, element.clientHeight * ratio]
  // Even the same size would clear it
  if (element.width !== Math.round(width)) element.width = Math.round(width)
  if (element.height !== Math.round(height)) element.height = Math.round(height)
  table.draw(penFor(element), files.value)
}

const stop = () => {
  window.clearTimeout(timer)
  cancelAnimationFrame(request)
}

const pause = () => {
  isPaused.value = true
  stop()
}

// Only as often as there is another picture; a hidden tab gets no frame, so it stops there
const tick = () => {
  const now = performance.now()
  const dt = Math.min(LONGEST, (now - last) / 1000)
  last = now
  turnsIn -= dt
  if (turnsIn <= 0) {
    turnsIn = TURNS
    // Not under the hand that holds it
    if (held === undefined) table.turn(1)
  }
  if (table.update(dt) && isStill) pause()
  draw()
  if (isPaused.value) return
  timer = window.setTimeout(
    () => (request = requestAnimationFrame(tick)),
    Math.min(table.next, turnsIn) * 1000
  )
}

const run = () => {
  stop()
  if (isPaused.value || !isSeen) return
  last = performance.now()
  tick()
}

const resume = () => {
  isPaused.value = false
  run()
}

const play = (id: string) => {
  animation.value = id
  table.play(id)
  resume()
}

const turn = (by: number) => {
  turnsIn = Infinity
  table.turn(by)
  draw()
}

// Of two fingers the first turns it
const grab = ({ isPrimary, pointerId, clientX }: PointerEvent) => {
  if (!isPrimary) return
  canvas.value?.setPointerCapture(pointerId)
  held = clientX
}

const drag = ({ isPrimary, clientX }: PointerEvent) => {
  if (!isPrimary || held === undefined) return
  const steps = Math.trunc((clientX - held) / DRAG)
  if (!steps) return
  held += steps * DRAG
  turn(steps)
}

const letGo = ({ isPrimary }: PointerEvent) => {
  if (isPrimary) held = undefined
}

watch(
  () => props.waits,
  (waits) => {
    if (!waits) void load()
  },
  { immediate: true }
)

// The canvas is there only while the animation's files are; both call as they start: one draws it, the other has it move while in sight
const size = new ResizeObserver(draw)
const sight = new IntersectionObserver((seen) => {
  isSeen = Boolean(seen.at(-1)?.isIntersecting)
  run()
})
const leave = () => {
  isSeen = false
  stop()
  size.disconnect()
  sight.disconnect()
}
watch(canvas, (element) => {
  leave()
  if (!element) return
  size.observe(element)
  sight.observe(element)
})

onBeforeUnmount(() => {
  hasLeft = true
  leave()
})
</script>

<style scoped>
.sprite-stage__view {
  display: grid;
  align-items: center;
  aspect-ratio: 4 / 3;
  background: var(--page);
  color: var(--ink);
}

.sprite-stage__canvas {
  display: block;
  width: 100%;
  aspect-ratio: 4 / 3;
  image-rendering: pixelated;
  cursor: grab;
  touch-action: pan-y pinch-zoom;
}

.sprite-stage__canvas:active {
  cursor: grabbing;
}
</style>
