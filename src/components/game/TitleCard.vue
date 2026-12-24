<template>
  <div class="title-card">
    <div class="title-card__part title-card__name">
      <h1>{{ SITE.name }}</h1>
      <p class="heading title-card__role">{{ SITE.role }}</p>
      <p>My portfolio is a different place on every visit. Go in and read what it holds.</p>
    </div>

    <div class="title-card__part">
      <p v-if="failed" role="alert">This browser could not start the game.</p>
      <template v-else>
        <ChoiceGroup v-model="cls" label="Class" :options="classes" class="title-card__choices" />
        <ChoiceGroup
          v-model="setting"
          label="Place"
          :options="places"
          class="title-card__choices title-card__places"
        />
        <AppButton variant="main" :loading="!ready" @click="emit('enter')">
          {{ enterText }}
        </AppButton>
        <ul class="inline-list title-card__keys small-text mouse-only">
          <li v-for="(does, key) in KEYS" :key="key">
            <kbd>{{ key }}</kbd> {{ does }}
          </li>
        </ul>
        <p class="small-text touch-only">Tap to walk, read or attack</p>
      </template>

      <SiteLinks class="title-card__links" />
      <p class="small-text">
        Every sprite is a 3D model turned into pixels. Spells and monsters adapted from D&amp;D.
      </p>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import AppButton from '../shared/AppButton.vue'
import ChoiceGroup from '../shared/ChoiceGroup.vue'
import SiteLinks from '../shared/SiteLinks.vue'
import { ABILITY_KEYS, DRINK, USE } from '../../game/controls'
import { CLASSES, HERO_CLASSES } from '../../game/rules/classes'
import type { HeroClass } from '../../game/types'
import { SETTING_IDS, SETTINGS, type SettingId } from '../../game/world/settings'
import { SITE } from '../../site'

const props = defineProps<{
  // How much of the art has loaded, from 0 to 1
  progress: number
  ready: boolean
  failed: boolean
}>()

const cls = defineModel<HeroClass>('cls', { required: true })
const setting = defineModel<SettingId>('setting', { required: true })

const emit = defineEmits<{ enter: [] }>()

const KEYS = {
  Click: 'walk, read or attack',
  'Right click': 'last ability',
  'W A S D': 'walk',
  [USE.name]: 'read',
  [`1 - ${ABILITY_KEYS.length}`]: 'abilities',
  [DRINK.name]: 'potion',
}
const classes = HERO_CLASSES.map((value) => {
  const { name, blurb } = CLASSES[value]
  return { value, name, text: blurb }
})
const places = SETTING_IDS.map((value) => ({ value, name: SETTINGS[value].name }))

// The engine comes first and tells no progress, nor does another level once all is loaded
const enterText = computed(() => {
  const { ready, progress } = props
  if (ready) return 'Enter'
  return progress && progress < 1 ? `Loading ${Math.round(progress * 100)}%` : 'Loading'
})
</script>

<style scoped>
/* Darker towards the edges, open in the middle, where the hero stands */
.title-card {
  position: relative;
  display: flex;
  flex-direction: column;
  gap: var(--title-gap);
  min-height: 100dvh;
  padding: 0 var(--gutter) var(--space-4);
  background: radial-gradient(
    ellipse at center,
    color-mix(in srgb, var(--page) 10%, transparent),
    color-mix(in srgb, var(--page) 90%, transparent) 72%
  );
  text-align: center;
}

/* It fades over the game, which already takes the clicks */
.title-card.fade-leave-active {
  pointer-events: none;
}

.title-card__part {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: var(--space-4);
}

.title-card__name {
  justify-content: flex-end;
  min-height: 36dvh;
  padding-top: var(--below-bar);
}

.title-card__part > :is(h1, p, ul, nav) {
  text-shadow: var(--shadow-text);
}

.title-card__role {
  color: var(--accent);
}

.title-card__choices {
  width: min(100%, var(--choices-width));
}

.title-card__places {
  --choice-width: var(--small-choice-width);
}

.title-card__keys {
  justify-content: center;
  column-gap: var(--space-3);
}

/* The links are taller than their text, so the card's gaps stay even */
.title-card__links {
  margin-block: calc(-1 * var(--space-2));
}

.title-card kbd {
  padding: 0 var(--space-1);
  border: var(--border-line);
  border-radius: var(--radius);
  color: var(--ink);
  font-family: var(--font-text);
}
</style>
