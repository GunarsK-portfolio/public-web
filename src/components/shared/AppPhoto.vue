<template>
  <img
    class="app-photo"
    :loading="loading"
    :src="addSourceToFileUrl(url)"
    :alt="alt"
    :style="{ aspectRatio: ratio }"
  />
</template>

<script setup lang="ts">
import { addSourceToFileUrl } from '../../utils/fileUrl'

// A photo cropped to its frame, which keeps its place while the photo loads
withDefaults(
  defineProps<{
    url: string | undefined
    alt: string
    ratio?: string | undefined
    // A prop, as Safari starts the download when it comes after the address
    loading?: 'lazy'
  }>(),
  { ratio: '4 / 3' }
)
</script>

<style scoped>
.app-photo {
  display: block;
  width: 100%;
  object-fit: cover;
}
</style>
