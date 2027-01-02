<template>
  <AppDialog open :title="name" @update:open="emit('close')">
    <div class="stack" @click.capture="openInNewTab">
      <BossFacts :boss="boss" />
      <PhotoGallery :photos="photosOf(boss)" :name="name" />
      <div>
        <AppButton :to="{ name: 'Bosses', params: { id: boss } }">Open its page</AppButton>
      </div>
    </div>
  </AppDialog>
</template>

<script setup lang="ts">
import BossFacts from '../bosses/BossFacts.vue'
import AppButton from '../shared/AppButton.vue'
import AppDialog from '../shared/AppDialog.vue'
import PhotoGallery from '../shared/PhotoGallery.vue'
import { photosOf } from '../../game/rules/bosses'
import { MONSTERS } from '../../game/rules/monsters'
import type { BossKind } from '../../game/world/bosses'
import { openInNewTab } from '../../utils/newTab'

// The painted figure of a boss, just picked up
const props = defineProps<{ boss: BossKind }>()

const emit = defineEmits<{ close: [] }>()

const { name } = MONSTERS[props.boss]
</script>
