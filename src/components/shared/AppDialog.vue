<template>
  <dialog
    ref="dialog"
    class="app-dialog frame"
    :aria-labelledby="titleId"
    @close="onClose"
    @pointerdown="onPointerDown"
    @click="onBackdropClick"
  >
    <div class="frame-body">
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

watch(open, sync)
onMounted(() => sync(open.value))
</script>

<style scoped>
.app-dialog {
  width: min(var(--dialog-width), 100vw - 2 * var(--gutter));
  max-height: var(--dialog-height);
  padding: 0;
  color: var(--ink);
}

.app-dialog::backdrop {
  background: var(--backdrop);
}

.app-dialog__head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: var(--space-4);
  margin-bottom: var(--space-4);
}
</style>
