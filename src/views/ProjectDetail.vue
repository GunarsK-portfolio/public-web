<template>
  <div class="page">
    <LoadState :loading="loading" :error="error" label="project" @retry="load">
      <template v-if="project">
        <PageHeader :title="project.title" :back="{ to: { name: 'Projects' }, label: 'Projects' }">
          <template v-if="project.githubUrl || project.liveUrl" #actions>
            <AppButton v-if="project.githubUrl" :href="project.githubUrl">
              <LogoGithub class="icon" aria-hidden="true" />
              GitHub
            </AppButton>
            <AppButton v-if="project.liveUrl" variant="main" :href="project.liveUrl">
              Live demo
            </AppButton>
          </template>
        </PageHeader>

        <div class="stack">
          <img
            v-if="imageUrl"
            :src="imageUrl"
            :alt="project.title"
            width="1200"
            height="400"
            class="photo project__image"
          />

          <ul v-if="project.category || project.featured" class="inline-list">
            <li v-if="project.category">
              <AppTag>{{ project.category }}</AppTag>
            </li>
            <li v-if="project.featured">
              <AppTag tone="accent">Featured</AppTag>
            </li>
          </ul>

          <AppPanel
            v-if="project.longDescription || facts.some((fact) => fact.value)"
            title="Overview"
          >
            <MarkdownContent v-if="project.longDescription" :source="project.longDescription" />
            <AppFields :fields="facts" class="project__facts" />
          </AppPanel>

          <AppPanel v-for="list in lists" :key="list.title" :title="list.title">
            <ul class="project__list">
              <li v-for="(item, index) in list.items" :key="index">{{ item }}</li>
            </ul>
          </AppPanel>

          <AppPanel v-if="project.technologies?.length" title="Technologies">
            <ul class="inline-list">
              <li v-for="tech in project.technologies" :key="tech.id">
                <AppTag>{{ tech.skill }}</AppTag>
              </li>
            </ul>
          </AppPanel>
        </div>
      </template>
    </LoadState>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { LogoGithub } from '@vicons/ionicons5'
import AppButton from '../components/shared/AppButton.vue'
import AppFields from '../components/shared/AppFields.vue'
import AppPanel from '../components/shared/AppPanel.vue'
import AppTag from '../components/shared/AppTag.vue'
import LoadState from '../components/shared/LoadState.vue'
import MarkdownContent from '../components/shared/MarkdownContent.vue'
import PageHeader from '../components/shared/PageHeader.vue'
import { api } from '../services'
import { useApiItem } from '../composables/useApiData'
import { useSeoMeta } from '../composables/useSeoMeta'
import { addSourceToFileUrl } from '../utils/fileUrl'
import { formatDateRange } from '../utils/date'

const { id, data: project, loading, error, load } = useApiItem(api.getProjectById)

const imageUrl = computed(() => addSourceToFileUrl(project.value?.imageFile?.url))

useSeoMeta({
  title: () => project.value?.title || 'Project Details',
  description: () => project.value?.description,
  image: imageUrl,
  path: `/projects/${id}`,
})

const facts = computed(() => {
  const p = project.value
  if (!p) return []
  return [
    { label: 'Dates', value: p.startDate && formatDateRange(p.startDate, p.endDate, p.isOngoing) },
    { label: 'Team size', value: p.teamSize },
    { label: 'Role', value: p.role },
  ]
})

const lists = computed(() =>
  [
    { title: 'Key features', items: project.value?.features },
    { title: 'Challenges', items: project.value?.challenges },
    { title: 'Key learnings', items: project.value?.learnings },
  ].filter((list) => list.items?.length)
)
</script>

<style scoped>
.project__image {
  aspect-ratio: 3 / 1;
  border: var(--border-frame);
  border-radius: var(--radius);
}

.project__facts {
  margin-top: var(--space-5);
}

.project__list {
  margin: 0;
  padding-left: var(--space-5);
}

.project__list li + li {
  margin-top: var(--space-2);
}
</style>
