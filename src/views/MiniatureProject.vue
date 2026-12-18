<template>
  <div class="page">
    <LoadState :loading="loading" :error="error" label="miniature" @retry="load">
      <template v-if="miniature">
        <PageHeader :title="miniature.name" :back="back" />
        <div class="stack columns">
          <div class="stack">
            <PhotoGallery
              v-if="miniature.images?.length"
              :photos="miniature.images"
              :name="miniature.name"
            />
            <AppPanel v-if="miniature.description" title="About">
              <p class="miniature__text">{{ miniature.description }}</p>
            </AppPanel>
          </div>

          <div class="stack">
            <AppFields :fields="facts" />

            <AppPanel v-if="techniques.length" title="Techniques">
              <ul class="inline-list">
                <li v-for="technique in techniques" :key="technique.id">
                  <AppTag>{{ technique.name }}</AppTag>
                </li>
              </ul>
            </AppPanel>

            <AppPanel v-if="paints.length" title="Paints">
              <ul class="inline-list">
                <li v-for="paint in paints" :key="paint.id">
                  <AppTooltip
                    v-slot="{ describedby }"
                    :text="`${paint.name}, ${paint.manufacturer}`"
                  >
                    <!-- The tooltip is the swatch's name -->
                    <button
                      type="button"
                      class="miniature__swatch"
                      :style="{ backgroundColor: paint.colorHex }"
                      :aria-labelledby="describedby"
                    />
                  </AppTooltip>
                </li>
              </ul>
            </AppPanel>
          </div>
        </div>
      </template>
    </LoadState>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import AppFields from '../components/shared/AppFields.vue'
import AppPanel from '../components/shared/AppPanel.vue'
import AppTag from '../components/shared/AppTag.vue'
import AppTooltip from '../components/shared/AppTooltip.vue'
import LoadState from '../components/shared/LoadState.vue'
import PageHeader from '../components/shared/PageHeader.vue'
import PhotoGallery from '../components/shared/PhotoGallery.vue'
import { api } from '../services'
import { useApiItem } from '../composables/useApiData'
import { useSeoMeta } from '../composables/useSeoMeta'
import { sortByHue } from '../utils/color'
import { formatDate } from '../utils/date'
import { addSourceToFileUrl } from '../utils/fileUrl'

const { id, data: miniature, loading, error, load } = useApiItem(api.getMiniatureById)

useSeoMeta({
  title: () => miniature.value?.name || 'Miniature Project',
  description: () => miniature.value?.description,
  image: () => addSourceToFileUrl(miniature.value?.images?.[0]?.url),
  path: `/miniatures/projects/${id}`,
})

const back = computed(() => {
  const theme = miniature.value?.theme
  return theme
    ? { to: { name: 'MiniatureTheme', params: { id: theme.id } }, label: theme.name }
    : { to: { name: 'Miniatures' }, label: 'Miniatures' }
})

// The theme is left out: the back link names it
const facts = computed(() => {
  const m = miniature.value
  if (!m) return []
  return [
    { label: 'Scale', value: m.scale },
    { label: 'Manufacturer', value: m.manufacturer },
    { label: 'Completed', value: formatDate(m.completedDate) },
    {
      label: 'Time spent',
      value: m.timeSpent && `${m.timeSpent} ${m.timeSpent === 1 ? 'hour' : 'hours'}`,
    },
    { label: 'Difficulty', value: m.difficulty },
  ]
})

const techniques = computed(() =>
  (miniature.value?.techniques ?? []).flatMap(({ technique }) => (technique ? [technique] : []))
)

const paints = computed(() =>
  sortByHue((miniature.value?.paints ?? []).flatMap(({ paint }) => (paint ? [paint] : [])))
)
</script>

<style scoped>
.miniature__text {
  margin: 0;
  white-space: pre-line;
}

.miniature__swatch {
  width: var(--control-size);
  height: var(--control-size);
  padding: 0;
  border: var(--border);
  border-radius: var(--radius);
  background: none;
  cursor: default;
}

.miniature__swatch:hover {
  border-color: var(--accent);
}
</style>
