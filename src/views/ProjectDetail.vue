<template>
  <div class="page">
    <LoadState :loading="loading" :error="error" label="project" @retry="load">
      <template v-if="project">
        <PageHeader :title="project.title" :back="{ to: { name: 'Projects' } }">
          <template #actions><ProjectLinks :project="project" /></template>
        </PageHeader>
        <ProjectContent :project="project" />
      </template>
    </LoadState>
  </div>
</template>

<script setup lang="ts">
import ProjectContent from '../components/portfolio/ProjectContent.vue'
import ProjectLinks from '../components/portfolio/ProjectLinks.vue'
import LoadState from '../components/shared/LoadState.vue'
import PageHeader from '../components/shared/PageHeader.vue'
import { api } from '../services'
import { useApiItem } from '../composables/useApiData'
import { useSeoMeta } from '../composables/useSeoMeta'
import { addSourceToFileUrl } from '../utils/fileUrl'

const { data: project, loading, error, load } = useApiItem('slug', api.getProjectBySlug)

useSeoMeta({
  title: () => project.value?.title,
  description: () => project.value?.description,
  image: () => addSourceToFileUrl(project.value?.imageFile?.url),
})
</script>
