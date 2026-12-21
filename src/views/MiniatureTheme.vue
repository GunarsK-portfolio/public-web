<template>
  <div class="page">
    <LoadState :loading="loading" :error="error" label="theme" @retry="load">
      <template v-if="theme">
        <PageHeader :title="theme.name" :back="{ to: { name: 'Miniatures' } }" />
        <div class="stack">
          <p v-if="theme.description" class="prose">{{ theme.description }}</p>
          <ul v-if="theme.miniatures?.length" class="card-grid">
            <li v-for="mini in theme.miniatures" :key="mini.id">
              <LinkCard
                :to="{ name: 'MiniatureProject', params: { id: mini.id } }"
                :title="mini.name"
                :image="mini.images?.[0]?.url"
              >
                <ul v-if="mini.scale || mini.manufacturer" class="inline-list">
                  <li v-if="mini.scale">
                    <AppTag>{{ mini.scale }}</AppTag>
                  </li>
                  <li v-if="mini.manufacturer">
                    <AppTag>{{ mini.manufacturer }}</AppTag>
                  </li>
                </ul>
              </LinkCard>
            </li>
          </ul>
          <p v-else>No miniatures in this theme yet.</p>
        </div>
      </template>
    </LoadState>
  </div>
</template>

<script setup lang="ts">
import AppTag from '../components/shared/AppTag.vue'
import LinkCard from '../components/shared/LinkCard.vue'
import LoadState from '../components/shared/LoadState.vue'
import PageHeader from '../components/shared/PageHeader.vue'
import { api } from '../services'
import { useApiItem } from '../composables/useApiData'
import { useSeoMeta } from '../composables/useSeoMeta'
import { addSourceToFileUrl } from '../utils/fileUrl'

const { data: theme, loading, error, load } = useApiItem('id', api.getMiniatureThemeById)

useSeoMeta({
  title: () => theme.value?.name,
  description: () => theme.value?.description,
  image: () => addSourceToFileUrl(theme.value?.coverImageFile?.url),
})
</script>
