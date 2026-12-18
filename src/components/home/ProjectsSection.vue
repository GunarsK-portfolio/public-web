<template>
  <n-space id="projects" vertical :size="32" class="hero-section-wrapper">
    <h2 class="hero-title">Featured Projects</h2>

    <n-divider />

    <LoadState :loading="loading" :error="error" label="projects" @retry="load">
      <n-grid :x-gap="24" :y-gap="24" :cols="1">
        <n-grid-item v-for="project in featuredProjects" :key="project.id">
          <n-card hoverable class="card-hoverable">
            <n-space vertical :size="16">
              <n-space justify="space-between" align="center">
                <h3 class="project-title">{{ project.title }}</h3>
                <n-space :size="8">
                  <n-button
                    v-if="project.githubUrl"
                    text
                    type="primary"
                    tag="a"
                    :href="project.githubUrl"
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    GitHub
                  </n-button>
                  <n-button
                    v-if="project.liveUrl"
                    text
                    type="success"
                    tag="a"
                    :href="project.liveUrl"
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    Live Demo
                  </n-button>
                </n-space>
              </n-space>

              <n-text class="project-description">{{ project.description }}</n-text>

              <n-space :size="8" class="project-tags">
                <n-tag
                  v-for="tech in project.technologies"
                  :key="tech.skill"
                  :type="getCategoryTagType(tech.type)"
                  size="small"
                >
                  {{ tech.skill }}
                </n-tag>
              </n-space>

              <n-button
                type="primary"
                @click="$router.push({ name: 'ProjectDetail', params: { id: project.id } })"
              >
                View Details
              </n-button>
            </n-space>
          </n-card>
        </n-grid-item>
      </n-grid>

      <n-space justify="center" class="view-all-wrapper">
        <n-button type="primary" size="large" @click="$router.push({ name: 'Projects' })">
          View All Projects
        </n-button>
      </n-space>
    </LoadState>
  </n-space>
</template>

<script setup>
import { computed } from 'vue'
import { NSpace, NDivider, NGrid, NGridItem, NCard, NText, NTag, NButton } from 'naive-ui'
import LoadState from '../shared/LoadState.vue'
import { usePortfolioContent } from '../../composables/usePortfolioContent'
import { getCategoryTagType } from '../../constants/skills'

const { data: projects, loading, error, load } = usePortfolioContent('projects').projects

const featuredProjects = computed(() => (projects.value ?? []).filter((p) => p.featured))
</script>

<style scoped>
.project-title {
  font-size: 24px;
  font-weight: 600;
  margin: 0;
}

.project-description {
  font-size: 16px;
  line-height: 1.5;
}

.project-tags {
  flex-wrap: wrap;
}

.view-all-wrapper {
  margin-top: 24px;
}

@media (max-width: 480px) {
  .project-title {
    font-size: 20px;
  }

  .project-description {
    font-size: 14px;
  }
}
</style>
