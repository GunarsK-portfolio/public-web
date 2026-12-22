<template>
  <ul v-if="project.technologies?.length" class="inline-list">
    <li v-for="tech in project.technologies" :key="tech.id">
      <AppTag>{{ tech.skill }}</AppTag>
    </li>
  </ul>
</template>

<script setup lang="ts">
import type { Project } from '../../types/api'
import AppTag from '../shared/AppTag.vue'

defineProps<{ project: Project }>()
</script>
