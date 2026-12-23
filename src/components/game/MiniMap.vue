<template>
  <div class="mini-map" aria-hidden="true">
    <canvas
      ref="canvas"
      class="mini-map__picture"
      :width="map.width * CELL"
      :height="map.height * CELL"
      :style="{ width: `${(100 * Math.SQRT2 * map.width) / (map.width + map.height)}%` }"
    ></canvas>
  </div>
</template>

<script setup lang="ts">
import { onMounted, useTemplateRef, watch } from 'vue'
import { MAP, VOID } from '../../game/art/palette'
import { penFor } from '../../game/art/px'
import { FLATNESS, type Point } from '../../game/iso'
import type { MapView } from '../../game/types'
import { pointAt } from '../../game/world/level'

const props = defineProps<{ map: MapView }>()

// Pixels a cell
const CELL = 2

const canvas = useTemplateRef('canvas')

const draw = () => {
  if (!canvas.value) return
  const pen = penFor(canvas.value)
  const { width, height, cells, hero, marks, foes } = props.map
  const mark = ({ x, y }: Point, colour: string, size = 3) => {
    pen.fillStyle = colour
    pen.fillRect(Math.floor(x * CELL) - 1, Math.floor(y * CELL) - 1, size, size)
  }
  pen.clearRect(0, 0, width * CELL, height * CELL)
  // Its dark edge: a CSS shadow would be made anew for every picture of the game
  cells.forEach((cell, i) => cell && mark(pointAt(props.map, i), VOID, CELL + 2))
  cells.forEach((cell, i) => {
    if (!cell) return
    pen.fillStyle = MAP[cell]
    const { x, y } = pointAt(props.map, i)
    pen.fillRect(x * CELL, y * CELL, CELL, CELL)
  })
  for (const foe of foes) mark(foe, MAP.foe)
  for (const { isRead, ...at } of marks) mark(at, isRead ? MAP.read : MAP.unread)
  mark(hero, MAP.hero)
}

onMounted(draw)
// Once the canvas has its size, which clears it
watch(() => props.map, draw, { flush: 'post' })
</script>

<style scoped>
.mini-map {
  position: relative;
  width: var(--map-width);
  aspect-ratio: calc(1 / v-bind(FLATNESS));
}

/* Turned and flattened like the crypt's floor */
.mini-map__picture {
  position: absolute;
  top: 50%;
  left: 50%;
  image-rendering: pixelated;
  opacity: 0.8;
  transform: translate(-50%, -50%) scaleY(v-bind(FLATNESS)) rotate(45deg);
}
</style>
