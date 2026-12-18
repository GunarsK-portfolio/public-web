<template>
  <n-space id="skills" vertical :size="32" class="hero-section-wrapper">
    <h2 class="hero-title">Skills & Technologies</h2>

    <n-divider />

    <LoadState :loading="loading" :error="error" label="skills" @retry="load">
      <div v-for="category in skillCategories" :key="category.name" class="skills-category">
        <h3 class="skills-category-title">{{ category.name }}</h3>
        <n-space :size="12" class="skills-tags">
          <n-tag
            v-for="skill in category.skills"
            :key="skill"
            :type="category.type"
            size="large"
            round
          >
            {{ skill }}
          </n-tag>
        </n-space>
      </div>
    </LoadState>
  </n-space>
</template>

<script setup>
import { computed } from 'vue'
import { NSpace, NDivider, NTag } from 'naive-ui'
import LoadState from '../shared/LoadState.vue'
import { usePortfolioContent } from '../../composables/usePortfolioContent'
import { getCategoryTagType, getCategoryOrder } from '../../constants/skills'

const { data: skills, loading, error, load } = usePortfolioContent('skills').skills

// Group skills by category and sort by category order
const skillCategories = computed(() => {
  const categories = {}

  for (const skill of skills.value ?? []) {
    if (!categories[skill.type]) {
      categories[skill.type] = {
        name: skill.type,
        type: getCategoryTagType(skill.type),
        order: getCategoryOrder(skill.type),
        skills: [],
      }
    }
    categories[skill.type].skills.push(skill.skill)
  }

  // Sort categories by their order property
  return Object.values(categories).sort((a, b) => a.order - b.order)
})
</script>

<style scoped>
.skills-category {
  margin-bottom: 32px;
}

.skills-category-title {
  font-size: 20px;
  font-weight: 600;
  margin-bottom: 16px;
}

.skills-tags {
  flex-wrap: wrap;
}
</style>
