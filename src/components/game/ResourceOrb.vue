<template>
  <!-- A press on it leaves the focus, and so the keys, with the hero -->
  <AppTooltip :text="`${name} ${value} / ${max}`" brief @mousedown.prevent>
    <span
      class="resource-orb"
      role="meter"
      tabindex="0"
      :aria-label="name"
      aria-valuemin="0"
      :aria-valuenow="value"
      :aria-valuemax="max"
      :aria-valuetext="`${value} / ${max}`"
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
import { computed, onBeforeUnmount, onMounted, useTemplateRef, watch } from 'vue'
import AppTooltip from '../shared/AppTooltip.vue'
import { Orb, ORB_SIZE, type Liquid } from '../../game/art/orb'
import { penFor } from '../../game/art/px'
import { prefersReducedMotion } from '../../utils/motion'

const props = defineProps<{
  name: Liquid
  value: number
  max: number
  paused: boolean
}>()

// Pictures a second
const FPS = 12

const canvas = useTemplateRef('canvas')
const share = computed(() => props.value / props.max)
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
  orb = new Orb(penFor(canvas.value), props.name)
  orb.show(share.value)
  turn()
})

watch(() => props.paused, turn)
watch(share, (now) => {
  if (isStill) orb?.show(now)
})

onBeforeUnmount(stop)
</script>

<style scoped>
.resource-orb {
  display: block;
  width: var(--orb-size);
  height: var(--orb-size);
  border-radius: 50%;
}

.resource-orb__picture {
  display: block;
  width: 100%;
  height: 100%;
  image-rendering: pixelated;
}
</style>
