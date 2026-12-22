<template>
  <dialog
    ref="dialog"
    class="app-dialog frame"
    :aria-labelledby="titleId"
    @close="onClose"
    @pointerdown="onPointerDown"
    @click="onBackdropClick"
    @keydown.enter="onEnter"
  >
    <div class="frame-body app-dialog__body">
      <div class="app-dialog__head">
        <h2 :id="titleId">{{ title }}</h2>
        <AppButton variant="text" label="Close" @click="close">
          <CloseOutline class="icon" aria-hidden="true" />
        </AppButton>
      </div>
      <slot />
    </div>
  </dialog>
</template>

<script setup lang="ts">
import { onMounted, useId, useTemplateRef, watch } from 'vue'
import { CloseOutline } from '@vicons/ionicons5'
import { returnFocus } from '../../utils/focus'
import AppButton from './AppButton.vue'

defineProps<{ title: string }>()

const open = defineModel<boolean>('open', { required: true })

const titleId = useId()
const dialog = useTemplateRef<HTMLDialogElement>('dialog')
let opener: HTMLElement | null = null
let pressedOutside = false

// Once per opening, since the native close event also follows close()
const restoreFocus = () => {
  if (opener) returnFocus(opener)
  opener = null
}

// Focus returns at once: the native close event comes a task later, after a navigation that closed the menu has moved it on
const close = () => {
  const element = dialog.value
  if (!element?.open) return
  element.close()
  restoreFocus()
}

const sync = (isOpen: boolean) => {
  const element = dialog.value
  if (!element || isOpen === element.open) return
  if (isOpen) {
    opener = document.activeElement instanceof HTMLElement ? document.activeElement : null
    element.showModal()
  } else {
    close()
  }
}

// Esc closes natively, without close()
const onClose = () => {
  open.value = false
  restoreFocus()
}

// A press inside that ends outside, as when selecting text, is no click outside
const onPointerDown = (event: PointerEvent) => {
  pressedOutside = event.target === dialog.value
}

const onBackdropClick = (event: MouseEvent) => {
  if (pressedOutside && event.target === dialog.value) close()
}

// Enter still held from the button that opened it must not press Close
const onEnter = (event: KeyboardEvent) => {
  if (event.repeat) event.preventDefault()
}

watch(open, sync)
onMounted(() => sync(open.value))
</script>

<style scoped>
.app-dialog {
  /* The frame's gradient, drawn for the tallest dialog, so the head's is the same in any */
  --face: var(--panel) 0 0 / 100% var(--dialog-height);

  width: min(var(--dialog-width), 100vw - 2 * var(--gutter));
  max-height: var(--dialog-height);
  /* A pull down at its top must not reload the page, which would end a run */
  overscroll-behavior: contain;
  padding: 0;
  background: var(--face);
  color: var(--ink);
  /* What takes the focus never lies under the head, whose title may need three lines */
  scroll-padding-top: calc(
    var(--space-5) + 3 * var(--leading-tight) * var(--text-lg) + var(--space-4)
  );
}

.app-dialog::backdrop {
  background: var(--backdrop);
}

.app-dialog__body {
  padding-top: 0;
}

/* Stays while a long content scrolls under it: as wide as the dialog but for the frame's inner lines, the top one drawn again */
.app-dialog__head {
  position: sticky;
  top: 0;
  z-index: var(--layer-head);
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--space-4);
  margin: 0 calc(var(--border-width) - var(--frame-pad)) var(--space-2);
  padding: var(--space-5) calc(var(--frame-pad) - var(--border-width)) var(--space-2);
  background: var(--face);
  box-shadow: inset 0 var(--border-width) var(--line);
}

/* An endless title scrolls, so it leaves room for what it names */
.app-dialog__head h2 {
  max-height: calc(0.4 * var(--dialog-height));
  /* The letters stand a hair below their line, which alone would make a short title scroll */
  padding-bottom: 0.05em;
  overflow-y: auto;
}
</style>
