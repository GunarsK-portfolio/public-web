<template>
  <div class="game-hud" :class="{ 'game-hud--paused': paused }">
    <MiniMap v-if="map" :map="map" class="game-hud__map" />
    <TitleBanner :banner="banner" :paused="paused" class="game-hud__banner" />
    <!-- A press on it leaves the focus, and so the keys, with the hero, and the right button is an attack -->
    <div class="game-hud__foot" @mousedown.prevent @contextmenu.prevent>
      <TargetReadout :target="target" class="game-hud__target" />
      <template v-if="vitals">
        <ResourceOrb
          name="Health"
          liquid="health"
          :value="vitals.health"
          :max="vitals.maxHealth"
          :paused="paused"
          :aid="vitals.aid"
          class="game-hud__life"
        />
        <ExperienceBar
          :level="vitals.level"
          :experience="vitals.experience"
          class="game-hud__experience"
        />
        <AbilityBar
          :cls="cls"
          :vitals="vitals"
          class="game-hud__abilities"
          @use="(id) => emit('use', id)"
        />
        <ResourceOrb
          :name="CLASSES[cls].resourceName"
          :liquid="CLASSES[cls].liquid"
          :value="vitals.resource"
          :max="vitals.maxResource"
          :paused="paused"
          :refusals="refusals"
          class="game-hud__resource"
        />
      </template>
    </div>
  </div>
</template>

<script setup lang="ts">
import AbilityBar from './AbilityBar.vue'
import ExperienceBar from './ExperienceBar.vue'
import MiniMap from './MiniMap.vue'
import ResourceOrb from './ResourceOrb.vue'
import TargetReadout from './TargetReadout.vue'
import TitleBanner from './TitleBanner.vue'
import { CLASSES } from '../../game/rules/classes'
import type { ActionId, HeroClass, HudView } from '../../game/types'

defineProps<HudView & { cls: HeroClass; paused: boolean }>()

const emit = defineEmits<{ use: [id: ActionId] }>()
</script>

<style scoped>
/* Over the canvas, which gets every press but those on the foot's controls */
.game-hud {
  position: fixed;
  inset: 0;
  container-type: size;
  display: flex;
  align-items: flex-end;
  justify-content: center;
  padding: var(--space-3) var(--gutter);
  pointer-events: none;
  image-rendering: pixelated;
  text-shadow: var(--shadow-text);
}

.game-hud--paused :deep(*) {
  animation-play-state: paused;
}

/* Under the bar at the window's top */
.game-hud__map {
  position: absolute;
  top: var(--below-bar);
  right: var(--gutter);
}

/* Over the hero's head */
.game-hud__banner {
  --over-head: clamp(var(--below-bar), 50% - 7.25rem, 26%);

  position: absolute;
  top: var(--over-head);
  inset-inline: 0;
  padding-inline: var(--gutter);
}

/* Under a toast of three lines, which would cover it in a low window */
body:has(.app-toast) .game-hud__banner {
  top: max(var(--over-head), var(--below-bar) + 7rem);
}

.game-hud__foot {
  display: grid;
  grid-template:
    'life experience resource' 1fr
    'life abilities resource' auto / auto 1fr auto;
  gap: var(--space-2) var(--space-4);
  align-items: end;
  width: min(var(--hud-width), 100%);
}

.game-hud__foot > :not(.game-hud__target) {
  pointer-events: auto;
}

.game-hud__life {
  grid-area: life;
}

.game-hud__experience {
  grid-area: experience;
}

/* In a low window the floor at the hero's feet lies under it, and a tap is for that */
@media (pointer: coarse) {
  .game-hud__foot > .game-hud__experience {
    pointer-events: none;
  }
}

.game-hud__abilities {
  grid-area: abilities;
  justify-self: center;
}

.game-hud__resource {
  grid-area: resource;
}

/* At the window's top, clear of the bar beside it; as wide as its meter at least, which has no width of its own */
.game-hud__target {
  /* What the bar and as much room on the other side take */
  --taken: 30rem;

  position: absolute;
  top: var(--bar-top);
  left: 50%;
  min-width: min(var(--readout-width), 100% - var(--taken));
  max-width: calc(100% - var(--taken));
  transform: translateX(-50%);
}

/* The map leaves room for a room's name, and the readout has the corner across from the bar */
@container (width < 48rem) {
  .game-hud__map {
    --map-width: 9.5rem;
  }

  .game-hud__target {
    /* The bar's words, and what stands around them */
    --taken: calc(2 * var(--gutter) + 6rem + 8.6 * var(--text-md));

    left: var(--gutter);
    transform: none;
  }
}

/* Two globes, the abilities and the gaps take 36.5rem; tightened they take 34rem, which a small phone held sideways has */
@container (width < 37rem) or ((width < 48rem) and (orientation: portrait)) {
  .game-hud__foot {
    --ability-size: 3rem;

    column-gap: var(--space-2);
  }
}

/* The abilities take a row of their own; upright the bar leaves no room beside it, so the name goes over them all */
@container (width < 34rem) or ((width < 48rem) and (orientation: portrait)) {
  .game-hud__foot {
    grid-template:
      'target target target' auto
      'life experience resource' auto
      'abilities abilities abilities' auto / auto 1fr auto;
  }
}

@container (width < 48rem) and (orientation: portrait) {
  .game-hud__target {
    --taken: 0rem;

    position: static;
    grid-area: target;
  }
}

/* A row of six in a window of 320 px */
@container (width < 21rem) {
  .game-hud__abilities {
    --ability-size: var(--control-size);

    gap: var(--space-1);
  }
}
</style>
