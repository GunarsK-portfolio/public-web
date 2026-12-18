<template>
  <div class="page">
    <PageHeader title="Projects" />
    <LoadState :loading="loading" :error="error" label="projects" @retry="load">
      <ul class="card-grid">
        <li v-for="project in projects" :key="project.id">
          <LinkCard
            :to="{ name: 'ProjectDetail', params: { id: project.id } }"
            :title="project.title"
          >
            <p>{{ project.description }}</p>
            <ul v-if="project.technologies?.length" class="inline-list">
              <li v-for="tech in project.technologies" :key="tech.id">
                <AppTag>{{ tech.skill }}</AppTag>
              </li>
            </ul>
          </LinkCard>
        </li>
      </ul>
    </LoadState>
  </div>
</template>

<script setup lang="ts">
import AppTag from '../components/shared/AppTag.vue'
import LinkCard from '../components/shared/LinkCard.vue'
import LoadState from '../components/shared/LoadState.vue'
import PageHeader from '../components/shared/PageHeader.vue'
import { usePortfolioContent } from '../composables/usePortfolioContent'
import { useSeoMeta } from '../composables/useSeoMeta'

useSeoMeta({
  title: 'Projects',
  description:
    'Browse my portfolio of full-stack development projects including microservices, e-commerce, and SaaS applications.',
  path: '/projects',
})

// public-api orders them: featured first, then the admin's display order, then newest
const { data: projects, loading, error, load } = usePortfolioContent('projects').projects
</script>
