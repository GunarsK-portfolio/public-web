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
import { penFor } from '../../game/art/px'
import type { Point } from '../../game/iso'
import type { MapCell, MapView } from '../../game/types'

const props = defineProps<{ map: MapView }>()

// Pixels a cell, and a mark
const CELL = 2
const MARK = 3
const COLOURS: Record<NonNullable<MapCell>, string> = {
  floor: 'rgb(58 48 46 / 0.8)',
  lit: 'rgb(92 76 60 / 0.8)',
  wall: 'rgb(196 160 108)',
}
const UNREAD = 'rgb(255 214 110)'
const READ = 'rgb(120 110 90)'
const HERO = 'rgb(255 255 255)'

const canvas = useTemplateRef('canvas')

const draw = () => {
  if (!canvas.value) return
  const pen = penFor(canvas.value)
  const { width, height, cells, hero, marks } = props.map
  pen.clearRect(0, 0, width * CELL, height * CELL)
  cells.forEach((cell, i) => {
    if (!cell) return
    pen.fillStyle = COLOURS[cell]
    pen.fillRect((i % width) * CELL, Math.floor(i / width) * CELL, CELL, CELL)
  })
  const mark = ({ x, y }: Point, colour: string) => {
    pen.fillStyle = colour
    pen.fillRect(Math.floor(x * CELL) - 1, Math.floor(y * CELL) - 1, MARK, MARK)
  }
  for (const { isRead, ...at } of marks) mark(at, isRead ? READ : UNREAD)
  mark(hero, HERO)
}

onMounted(draw)
// Once the canvas has its size, which clears it
watch(() => props.map, draw, { flush: 'post' })
</script>

<style scoped>
.mini-map {
  position: relative;
  width: var(--map-width);
  aspect-ratio: 2;
}

/* Turned and flattened like the crypt's floor */
.mini-map__picture {
  position: absolute;
  top: 50%;
  left: 50%;
  image-rendering: pixelated;
  opacity: 0.62;
  transform: translate(-50%, -50%) scaleY(0.5) rotate(45deg);
}
</style>
