<template>
  <span
    class="app-tooltip"
    @pointerenter="onPointerEnter"
    @mouseenter="onMouseEnter"
    @mouseleave="hovered = false"
    @focusin="focused = true"
    @focusout="focused = false"
    @pointerdown="onPointerDown"
  >
    <slot :describedby="tipId" />
    <span
      v-show="shown"
      :id="tipId"
      ref="tip"
      role="tooltip"
      class="app-tooltip__tip"
      :style="{ '--shift': `${shift}px`, '--edge': `${EDGE_PX}px` }"
    >
      <span class="box app-tooltip__text">
        <slot name="tip">{{ text }}</slot>
      </span>
    </span>
  </span>
</template>

<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, ref, useId, useTemplateRef, watch } from 'vue'
import { useTimer } from '../../composables/useTimer'

const props = withDefaults(
  defineProps<{
    // Or the slot "tip"
    text?: string
    // How long a tap shows it: until the next one elsewhere, a moment where the browser never tells of that one, or not at all
    tap?: 'lasting' | 'brief' | 'nothing'
  }>(),
  { text: '', tap: 'lasting' }
)

// The gap kept between the tip and the window's edge
const EDGE_PX = 8
const BRIEF_MS = 2000

const tipId = useId()
const tip = useTemplateRef<HTMLElement>('tip')
const hovered = ref(false)
const focused = ref(false)
const dismissed = ref(false)
// How far the tip moves sideways from the trigger's centre to stay inside the window
const shift = ref(0)

// Hover and focus each keep it open; Esc anywhere hides it until both have left (WCAG 1.4.13)
const active = computed(() => hovered.value || focused.value)
const shown = computed(() => active.value && !dismissed.value)

watch(active, (isActive) => {
  if (!isActive) dismissed.value = false
})

const onKeydown = (event: KeyboardEvent) => {
  if (event.key === 'Escape') dismissed.value = true
}

let isTouch = false
const { start: hideSoon } = useTimer(() => (hovered.value = false), BRIEF_MS)

const onPointerEnter = ({ pointerType }: PointerEvent) => {
  isTouch = pointerType !== 'mouse'
}

// The browser takes a tap for a mouse that comes
const onMouseEnter = () => {
  if (props.tap !== 'nothing' || !isTouch) hovered.value = true
}

const onPointerDown = ({ pointerType }: PointerEvent) => {
  if (props.tap !== 'brief' || pointerType === 'mouse') return
  // Only the finger's part ends, so a keyboard focus that came meanwhile keeps it open
  hovered.value = true
  hideSoon()
}

watch(shown, async (isShown) => {
  if (!isShown) {
    document.removeEventListener('keydown', onKeydown)
    return
  }
  document.addEventListener('keydown', onKeydown)
  shift.value = 0
  await nextTick()
  const box = tip.value?.getBoundingClientRect()
  if (!box) return
  const right = document.documentElement.clientWidth - EDGE_PX
  if (box.left < EDGE_PX) shift.value = EDGE_PX - box.left
  else if (box.right > right) shift.value = right - box.right
})
onBeforeUnmount(() => document.removeEventListener('keydown', onKeydown))
</script>

<style scoped>
.app-tooltip {
  position: relative;
  display: inline-flex;
  vertical-align: top;
}

/* Its padding bridges the gap to the trigger, so the pointer can move onto the text */
.app-tooltip__tip {
  position: absolute;
  bottom: 100%;
  left: 50%;
  z-index: var(--layer-tooltip);
  width: max-content;
  /* Never wider than the window less the edge gap on each side */
  max-width: min(var(--tooltip-width), calc(100vw - 2 * var(--edge)));
  padding-bottom: var(--space-2);
  transform: translateX(calc(-50% + var(--shift)));
}

.app-tooltip__text {
  display: block;
  padding: var(--space-2) var(--space-3);
  font-size: var(--text-sm);
}
</style>
