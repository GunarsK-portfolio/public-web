<template>
  <AppTooltip :text="`${name} ${figureOf(value, max)}`" tap="brief">
    <span
      ref="glass"
      class="resource-orb"
      :class="[
        aid && `resource-orb--${aid}`,
        { 'resource-orb--low': isLow, 'resource-orb--refused': isRefused },
      ]"
      v-bind="meterOf(name, value, max)"
      tabindex="0"
    >
      <canvas
        ref="canvas"
        class="resource-orb__picture"
        :width="ORB_SIZE"
        :height="ORB_SIZE"
      ></canvas>
    </span>
  </AppTooltip>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, useTemplateRef, watch } from 'vue'
import AppTooltip from '../shared/AppTooltip.vue'
import { useTimer } from '../../composables/useTimer'
import { Orb, ORB_SIZE, type Liquid } from '../../game/art/orb'
import { penFor, shownAt } from '../../game/art/px'
import type { Aid } from '../../game/run'
import { figureOf, meterOf } from '../../utils/meter'
import { prefersReducedMotion } from '../../utils/motion'

const props = defineProps<{
  name: string
  liquid: Liquid
  value: number
  max: number
  paused: boolean
  // It is the hero's life
  vital?: boolean
  // What helps him now
  aid?: Aid | undefined
  // How often there was not enough in it
  refusals?: number
}>()

const SIZE = shownAt(ORB_SIZE)
// Pictures a second
const FPS = 12
// Below this share his life is in danger
const LOW = 0.3
const REFUSED_MS = 300
const SHAKE = [0, -4, 4, 0].map((x) => ({ transform: `translateX(${x}px)` }))

const canvas = useTemplateRef('canvas')
const glass = useTemplateRef('glass')
const share = computed(() => props.value / props.max)
const isLow = computed(() => props.vital && share.value < LOW)
const isRefused = ref(false)
const isStill = prefersReducedMotion()

let orb: Orb | undefined
let timer: number | undefined

const stop = () => window.clearInterval(timer)

const turn = () => {
  stop()
  if (isStill || props.paused) return
  timer = window.setInterval(() => orb?.update(1 / FPS, share.value), 1000 / FPS)
}

onMounted(() => {
  if (!canvas.value) return
  orb = new Orb(penFor(canvas.value), props.liquid)
  orb.show(share.value)
  turn()
})

watch(() => props.paused, turn)
watch(share, (now) => {
  if (isStill) orb?.show(now)
})

const { start: calmSoon } = useTimer(() => (isRefused.value = false), REFUSED_MS)

// It shakes anew each time; where nothing may move its edge changes for as long
watch(
  () => props.refusals,
  () => {
    if (!isStill) {
      glass.value?.animate(SHAKE, REFUSED_MS)
      return
    }
    isRefused.value = true
    calmSoon()
  }
)

onBeforeUnmount(stop)
</script>

<style scoped>
.resource-orb {
  width: v-bind(SIZE);
  height: v-bind(SIZE);
  border-radius: 50%;
}

.resource-orb--shield {
  box-shadow: var(--glow) var(--ward);
}

.resource-orb--surge {
  box-shadow: var(--glow) var(--surge);
}

/* Over the glow of what helps him */
.resource-orb--low {
  box-shadow: var(--glow) var(--bad);
  animation: resource-orb-low 0.8s steps(2) infinite;
}

@keyframes resource-orb-low {
  50% {
    box-shadow: none;
  }
}

.resource-orb--refused {
  box-shadow: var(--glow) var(--accent);
}

.resource-orb__picture {
  display: block;
  width: 100%;
  height: 100%;
  image-rendering: pixelated;
}
</style>
