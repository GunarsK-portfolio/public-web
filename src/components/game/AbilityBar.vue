<template>
  <ul class="inline-list ability-bar">
    <li v-for="button in buttons" :key="button.id">
      <AppTooltip tap="nothing">
        <template #default="{ describedby }">
          <!-- On the press, since a second finger gets no click while the first one walks -->
          <AppButton
            :label="button.label"
            :aria-describedby="describedby"
            :aria-disabled="button.isOff || undefined"
            class="ability-bar__button"
            :class="{
              'ability-bar__button--dim': button.isDim,
              'ability-bar__button--locked': button.lock,
              'ability-bar__button--spent': button.isSpent,
            }"
            @pointerdown="onPointerDown($event, button.id)"
            @click="onClick($event, button.id)"
          >
            <canvas
              ref="icons"
              class="ability-bar__icon"
              :width="ICON_SIZE"
              :height="ICON_SIZE"
            ></canvas>
            <span
              v-if="button.rest"
              :key="button.rest.from"
              class="ability-bar__rest"
              :style="{ animationDuration: `${button.rest.until - button.rest.from}s` }"
            ></span>
            <span v-if="button.isSecond" class="ability-bar__mark mouse-only"></span>
            <kbd class="ability-bar__key mouse-only">{{ button.key }}</kbd>
            <span v-if="button.lock" class="ability-bar__lock">{{ button.lock }}</span>
            <span v-else-if="button.figure !== undefined" class="ability-bar__figure">
              {{ button.figure }}
            </span>
          </AppButton>
        </template>
        <template #tip>
          <span class="heading ability-bar__line">{{ button.name }}</span>
          <span v-for="line in button.lines" :key="line" class="ability-bar__line">{{ line }}</span>
        </template>
      </AppTooltip>
    </li>
  </ul>
</template>

<script setup lang="ts">
import { computed, onMounted, useTemplateRef } from 'vue'
import AppButton from '../shared/AppButton.vue'
import AppTooltip from '../shared/AppTooltip.vue'
import { ICON_SIZE, iconOf } from '../../game/art/icons'
import { penFor, shownAt } from '../../game/art/px'
import { ABILITY_KEYS, DRINK } from '../../game/controls'
import { ABILITIES, abilitiesOf, barTo, takesScroll } from '../../game/rules/abilities'
import { CLASSES } from '../../game/rules/classes'
import { canDrink, LOOT } from '../../game/rules/loot'
import type { Rest } from '../../game/run'
import type { ActionId, HeroClass, Vitals } from '../../game/types'
import { counted } from '../../utils/counted'

const props = defineProps<{ cls: HeroClass; vitals: Vitals }>()

const emit = defineEmits<{ use: [id: ActionId] }>()

const ICON = shownAt(ICON_SIZE)

interface Button {
  id: ActionId
  name: string
  // What a screen reader calls it
  label: string
  key: string
  // What its card says under the name
  lines: string[]
  // Its cost unless a scroll pays, or how many there are
  figure?: number | undefined
  // What it waits for
  lock?: string | undefined
  rest?: Rest | undefined
  // What a right click repeats
  isSecond?: boolean
  // Too costly, or none left
  isSpent: boolean
  // More than a rest keeps it from him
  isDim: boolean
  isOff: boolean
}

const buttons = computed((): Button[] => {
  const { vitals } = props
  const resource = CLASSES[props.cls].resourceName.toLowerCase()
  const abilities = abilitiesOf(props.cls).map((id, i): Button => {
    const { name, level, cost, text, hasScroll } = ABILITIES[id]
    const bar = barTo(id, vitals)
    const rest = vitals.rests[id]
    const scrolls = hasScroll ? vitals.scrolls : 0
    return {
      id,
      name,
      label: bar === 'level' ? `${name}, level ${level}` : name,
      key: ABILITY_KEYS[i]?.name ?? '',
      lines: [
        cost ? `${cost} ${resource}` : '',
        text,
        scrolls ? counted(scrolls, 'scroll') : '',
      ].filter(Boolean),
      figure: takesScroll(id, vitals) ? undefined : cost || undefined,
      lock: bar === 'level' ? `Lv ${level}` : undefined,
      rest,
      isSecond: id === vitals.second,
      isSpent: bar === 'cost',
      isDim: Boolean(bar),
      isOff: Boolean(bar ?? rest),
    }
  })
  const { name, text } = LOOT.potion
  const isNoUse = !canDrink(vitals, vitals.maxHealth)
  const potion: Button = {
    id: 'potion',
    name,
    label: `${name}, ${vitals.potions}`,
    key: DRINK.name,
    lines: [text],
    figure: vitals.potions,
    isSpent: !vitals.potions,
    isDim: isNoUse,
    isOff: isNoUse,
  }
  return [...abilities, potion]
})

const icons = useTemplateRef<HTMLCanvasElement[]>('icons')

// The hero's class never changes while he plays
onMounted(() => {
  buttons.value.forEach(({ id }, i) => {
    const canvas = icons.value?.[i]
    if (canvas) penFor(canvas).drawImage(iconOf(id), 0, 0)
  })
})

const onPointerDown = ({ button }: PointerEvent, id: ActionId) => {
  if (button === 0) emit('use', id)
}

// A key's click counts no presses, and a screen reader's in Firefox names no pointer; one from a press has done its work already
const onClick = ({ detail, pointerType }: PointerEvent, id: ActionId) => {
  if (!detail || pointerType === '') emit('use', id)
}
</script>

<style scoped>
.ability-bar {
  flex-wrap: nowrap;
}

.ability-bar > :last-child {
  margin-left: var(--space-2);
}

.ability-bar .ability-bar__button {
  position: relative;
  width: var(--ability-size);
  height: var(--ability-size);
  padding: 0;
  touch-action: none;
}

.ability-bar__icon {
  width: v-bind(ICON);
  height: v-bind(ICON);
  image-rendering: pixelated;
}

.ability-bar__button--dim .ability-bar__icon {
  filter: saturate(0.25) brightness(0.55);
}

.ability-bar__button--locked .ability-bar__icon {
  filter: grayscale(1) brightness(0.4);
}

.ability-bar__key,
.ability-bar__lock,
.ability-bar__figure {
  position: absolute;
  font-family: var(--font-text);
  /* Enlarged text stays inside the button; the card has it at its full size */
  font-size: min(var(--text-sm), 0.3125 * var(--ability-size));
  font-weight: 700;
  line-height: 1;
  white-space: nowrap;
  text-shadow: var(--shadow-text);
}

.ability-bar__key {
  top: var(--space-1);
  left: var(--space-1);
  color: var(--dim);
}

.ability-bar__lock,
.ability-bar__figure {
  bottom: var(--space-1);
}

.ability-bar__figure {
  right: var(--space-1);
}

.ability-bar__button--spent .ability-bar__figure {
  color: var(--bad);
}

.ability-bar__mark {
  position: absolute;
  inset: calc(-1 * var(--border-width));
  border-radius: var(--radius);
  box-shadow: var(--shadow-chosen);
}

/* The dark that sweeps away while it rests; all of it until the end where nothing may move */
.ability-bar__rest {
  position: absolute;
  inset: 0;
  background: conic-gradient(var(--backdrop) var(--left), transparent 0);
  animation: ability-rest linear forwards;
}

@property --left {
  syntax: '<percentage>';
  inherits: false;
  initial-value: 100%;
}

@keyframes ability-rest {
  to {
    --left: 0%;
  }
}

.ability-bar__line {
  display: block;
}
</style>
