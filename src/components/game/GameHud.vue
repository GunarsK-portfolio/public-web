<template>
  <div class="game-hud">
    <MiniMap v-if="map" :map="map" class="game-hud__map" />
    <TargetReadout :target="target" class="game-hud__target" />
    <TitleBanner :card="card" :paused="paused" class="game-hud__card" />
    <div v-if="vitals" class="game-hud__orbs">
      <ResourceOrb
        name="Hit points"
        :value="vitals.health"
        :max="vitals.maxHealth"
        :paused="paused"
      />
      <ResourceOrb
        :name="CLASSES[cls].resourceName"
        :value="vitals.resource"
        :max="vitals.maxResource"
        :paused="paused"
      />
    </div>
  </div>
</template>

<script setup lang="ts">
import MiniMap from './MiniMap.vue'
import ResourceOrb from './ResourceOrb.vue'
import TargetReadout from './TargetReadout.vue'
import TitleBanner from './TitleBanner.vue'
import { CLASSES } from '../../game/rules/classes'
import type { HeroClass, MapView, Titled, Vitals } from '../../game/types'

defineProps<{
  cls: HeroClass
  vitals: Vitals | undefined
  map: MapView | undefined
  target: Titled | undefined
  card: Titled | undefined
  paused: boolean
}>()
</script>

<style scoped>
/* Over the canvas, which gets every press but those on the globes */
.game-hud {
  position: fixed;
  inset: 0;
  container-type: size;
  pointer-events: none;
}

.game-hud > * {
  position: absolute;
}

/* Under the bar at the window's top */
.game-hud__map {
  top: var(--below-bar);
  right: var(--gutter);
}

.game-hud__target,
.game-hud__card,
.game-hud__orbs {
  left: 50%;
  transform: translateX(-50%);
}

.game-hud__target {
  top: var(--space-3);
}

/* Over the hero's head */
.game-hud__card {
  top: 26%;
  width: 100%;
  padding-inline: var(--gutter);
}

.game-hud__orbs {
  bottom: var(--space-3);
  display: flex;
  justify-content: space-between;
  width: min(var(--hud-width), 100% - 2 * var(--gutter));
}

.game-hud__orbs > * {
  pointer-events: auto;
}

/* The bar leaves no room beside it, so the name goes between the globes; the map leaves room for a room's name */
@container (width < 48rem) {
  .game-hud__map {
    --map-width: 9.5rem;
  }

  .game-hud__target {
    top: auto;
    bottom: var(--space-3);
    width: calc(100% - 2 * (var(--gutter) + var(--orb-size) + var(--space-1)));
  }
}
</style>
