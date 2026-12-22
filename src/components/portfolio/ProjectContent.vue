<template>
  <div class="stack">
    <!-- The title names the photo -->
    <img
      v-if="project.imageFile?.url"
      :src="addSourceToFileUrl(project.imageFile.url)"
      alt=""
      width="1200"
      height="400"
      class="photo project-content__image"
    />

    <ul v-if="project.category || project.featured" class="inline-list">
      <li v-if="project.category">
        <AppTag>{{ project.category }}</AppTag>
      </li>
      <li v-if="project.featured">
        <AppTag tone="accent">Featured</AppTag>
      </li>
    </ul>

    <AppPanel v-if="project.longDescription || facts.some(hasValue)" title="Overview">
      <div class="stack">
        <MarkdownContent v-if="project.longDescription" :source="project.longDescription" />
        <AppFields :fields="facts" />
      </div>
    </AppPanel>

    <AppPanel v-for="list in lists" :key="list.title" :title="list.title">
      <ul>
        <li v-for="(item, index) in list.items" :key="index">{{ item }}</li>
      </ul>
    </AppPanel>

    <AppPanel v-if="project.technologies?.length" title="Technologies">
      <TechnologyTags :project="project" />
    </AppPanel>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import type { Project } from '../../types/api'
import { formatDateRange } from '../../utils/date'
import { hasValue } from '../../utils/fields'
import { addSourceToFileUrl } from '../../utils/fileUrl'
import AppFields from '../shared/AppFields.vue'
import AppPanel from '../shared/AppPanel.vue'
import AppTag from '../shared/AppTag.vue'
import MarkdownContent from '../shared/MarkdownContent.vue'
import TechnologyTags from './TechnologyTags.vue'

// A project's case study, without its title and links
const props = defineProps<{ project: Project }>()

const facts = computed(() => {
  const { startDate, endDate, isOngoing, teamSize, role } = props.project
  return [
    { label: 'Dates', value: formatDateRange(startDate, endDate, isOngoing) },
    { label: 'Team size', value: teamSize },
    { label: 'Role', value: role },
  ]
})

const lists = computed(() =>
  [
    { title: 'Key features', items: props.project.features },
    { title: 'Challenges', items: props.project.challenges },
    { title: 'Key learnings', items: props.project.learnings },
  ].filter((list) => list.items?.length)
)
</script>

<style scoped>
.project-content__image {
  aspect-ratio: 3 / 1;
  border: var(--border-frame);
  border-radius: var(--radius);
}
</style>
