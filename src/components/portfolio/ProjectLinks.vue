<template>
  <div v-if="project.githubUrl || project.liveUrl" class="inline-list">
    <AppButton v-if="project.githubUrl" :href="project.githubUrl">
      <LogoGithub class="icon" aria-hidden="true" />
      GitHub
    </AppButton>
    <AppButton v-if="project.liveUrl" variant="main" :href="project.liveUrl">Live demo</AppButton>
  </div>
</template>

<script setup lang="ts">
import { LogoGithub } from '@vicons/ionicons5'
import type { Project } from '../../types/api'
import AppButton from '../shared/AppButton.vue'

defineProps<{ project: Project }>()
</script>
