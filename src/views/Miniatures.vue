<template>
  <div class="page">
    <PageHeader title="Miniatures" />
    <LoadState :loading="loading" :error="error" label="miniature themes" @retry="load">
      <ul class="card-grid">
        <li v-for="theme in themes" :key="theme.id">
          <LinkCard
            :to="{ name: 'MiniatureTheme', params: { id: theme.id } }"
            :title="theme.name"
            :image="addSourceToFileUrl(theme.coverImageFile?.url)"
          >
            <p v-if="theme.description">{{ theme.description }}</p>
          </LinkCard>
        </li>
      </ul>
    </LoadState>
  </div>
</template>

<script setup lang="ts">
import LinkCard from '../components/shared/LinkCard.vue'
import LoadState from '../components/shared/LoadState.vue'
import PageHeader from '../components/shared/PageHeader.vue'
import { api } from '../services'
import { useApiData } from '../composables/useApiData'
import { useSeoMeta } from '../composables/useSeoMeta'
import { addSourceToFileUrl } from '../utils/fileUrl'

useSeoMeta({
  title: 'Miniatures',
  description:
    'Explore my miniature painting projects organized by theme, featuring fantasy, sci-fi, and historical miniatures.',
  path: '/miniatures',
})

const { data: themes, loading, error, load } = useApiData(api.getMiniatureThemes)
</script>
