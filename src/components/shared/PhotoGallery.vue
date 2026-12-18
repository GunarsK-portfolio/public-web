<template>
  <div v-if="current" class="photo-gallery">
    <button
      type="button"
      class="photo-gallery__main"
      aria-haspopup="dialog"
      @click="enlarged = true"
    >
      <img class="photo" :src="addSourceToFileUrl(current.url)" :alt="altOf(current)" />
    </button>
    <p v-if="current.caption" class="photo-gallery__caption">{{ current.caption }}</p>
    <div v-if="photos.length > 1" class="photo-gallery__thumbs">
      <button
        v-for="(photo, index) in photos"
        :key="photo.id"
        type="button"
        class="photo-gallery__thumb"
        :aria-pressed="index === selected"
        @click="selected = index"
      >
        <img class="photo" :src="addSourceToFileUrl(photo.url)" :alt="altOf(photo)" />
      </button>
    </div>
    <AppDialog v-model:open="enlarged" :title="altOf(current)">
      <img class="photo-gallery__large" :src="addSourceToFileUrl(current.url)" alt="" />
    </AppDialog>
  </div>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import type { MiniatureImage } from '../../types/api'
import { addSourceToFileUrl } from '../../utils/fileUrl'
import AppDialog from './AppDialog.vue'

const props = defineProps<{
  photos: MiniatureImage[]
  // The alt text of a photo without a caption
  name: string
}>()

const selected = ref(0)
const enlarged = ref(false)

const current = computed(() => props.photos[selected.value])

watch(
  () => props.photos,
  () => {
    selected.value = 0
  }
)

const altOf = (photo: MiniatureImage) => photo.caption || props.name
</script>

<style scoped>
.photo-gallery__main {
  display: block;
  width: 100%;
  padding: 0;
  border: var(--border);
  border-radius: var(--radius);
  background: var(--page);
  cursor: zoom-in;
}

.photo-gallery__main .photo {
  object-fit: contain;
}

.photo-gallery__caption {
  margin: var(--space-2) 0 0;
  color: var(--dim);
}

.photo-gallery__thumbs {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(6rem, 1fr));
  gap: var(--space-2);
  margin-top: var(--space-3);
}

.photo-gallery__thumb {
  padding: 0;
  border: var(--border);
  border-color: var(--line);
  border-radius: var(--radius);
  background: var(--page);
  cursor: pointer;
}

.photo-gallery__thumb[aria-pressed='true'] {
  border-color: var(--accent);
}

.photo-gallery__large {
  display: block;
  width: 100%;
  max-height: 70vh;
  object-fit: contain;
}
</style>
