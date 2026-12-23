<template>
  <div v-if="current" class="photo-gallery">
    <button
      type="button"
      class="photo-gallery__main"
      aria-haspopup="dialog"
      @click="enlarged = true"
      @keydown.enter="ignoreHeldKey"
    >
      <AppPhoto :url="current.url" :alt="altOf(current)" />
    </button>
    <!-- Every caption in one cell, so the tallest sets the height and the thumbnails never move -->
    <div v-if="photos.some((photo) => photo.caption)" class="photo-gallery__captions">
      <p
        v-for="(photo, index) in photos"
        :key="photo.id"
        class="photo-gallery__caption"
        :class="{ 'photo-gallery__caption--hidden': index !== selected }"
      >
        {{ photo.caption }}
      </p>
    </div>
    <div v-if="photos.length > 1" class="photo-gallery__thumbs">
      <button
        v-for="(photo, index) in photos"
        :key="photo.id"
        type="button"
        class="photo-gallery__thumb"
        :aria-pressed="index === selected"
        @click="selected = index"
      >
        <AppPhoto :url="photo.url" :alt="altOf(photo)" />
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
import { ignoreHeldKey } from '../../utils/keys'
import AppDialog from './AppDialog.vue'
import AppPhoto from './AppPhoto.vue'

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

.photo-gallery__main > img {
  object-fit: contain;
}

.photo-gallery__main:hover,
.photo-gallery__thumb:hover {
  border-color: var(--accent);
}

.photo-gallery__captions {
  display: grid;
  margin-top: var(--space-2);
  color: var(--dim);
}

.photo-gallery__caption {
  grid-area: 1 / 1;
}

.photo-gallery__caption--hidden {
  visibility: hidden;
}

.photo-gallery__thumbs {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(var(--thumb-width), 1fr));
  gap: var(--space-2);
  margin-top: var(--space-3);
}

.photo-gallery__thumb {
  padding: 0;
  border: var(--border-line);
  border-radius: var(--radius);
  background: var(--page);
  cursor: pointer;
}

.photo-gallery__thumb[aria-pressed='true'] {
  border-color: var(--accent);
  box-shadow: var(--shadow-chosen);
}

.photo-gallery__large {
  display: block;
  width: 100%;
  max-height: var(--enlarged-photo-height);
  object-fit: contain;
}
</style>
