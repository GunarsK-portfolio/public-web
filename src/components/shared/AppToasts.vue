<template>
  <div ref="root" class="app-toasts screen-only" @focusin="onFocusIn">
    <!-- Live regions stay mounted, so screen readers announce what is added to them -->
    <div v-for="(role, kind) in TOAST_ROLES" :key="kind" :role="role">
      <div
        v-for="toast in toasts.filter((item) => item.kind === kind)"
        :key="toast.id"
        class="box app-toast"
        :class="`app-toast--${kind}`"
      >
        <span>{{ toast.text }}</span>
        <AppButton variant="text" label="Dismiss" @click="dismiss(toast.id)">
          <CloseOutline class="icon" aria-hidden="true" />
        </AppButton>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { onBeforeUpdate, onUpdated, useTemplateRef } from 'vue'
import { CloseOutline } from '@vicons/ionicons5'
import { TOAST_ROLES, useToast } from '../../composables/useToast'
import { returnFocus } from '../../utils/focus'
import AppButton from './AppButton.vue'

const { toasts, dismiss } = useToast()

const root = useTemplateRef<HTMLElement>('root')
// Where focus came from, so a toast that leaves with focus inside hands it back instead of dropping it on the page body
let returnTo: HTMLElement | null = null
let hadFocus = false

const onFocusIn = (event: FocusEvent) => {
  const from = event.relatedTarget
  if (from instanceof HTMLElement && !root.value?.contains(from)) returnTo = from
}

onBeforeUpdate(() => {
  hadFocus = root.value?.contains(document.activeElement) ?? false
})

onUpdated(() => {
  if (!hadFocus || root.value?.contains(document.activeElement)) return
  returnFocus(returnTo)
})
</script>

<style scoped>
/* Under the header, then held at --toasts-top, so it covers neither the bar above nor the control that sent it */
.app-toasts {
  position: sticky;
  top: var(--toasts-top);
  z-index: var(--layer-toasts);
  width: min(var(--toast-width), 100vw - 2 * var(--gutter));
  height: 0;
  margin-inline: auto;
}

.app-toast {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--space-3);
  margin-top: var(--space-2);
  padding: var(--space-2) var(--space-2) var(--space-2) var(--space-4);
}

.app-toast--success {
  border-color: var(--good);
}

.app-toast--error {
  border-color: var(--bad);
}
</style>
