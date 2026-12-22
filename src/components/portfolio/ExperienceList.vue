<template>
  <div v-for="job in jobs" :key="job.id" class="entry keep-together">
    <h3>{{ job.position }}</h3>
    <p class="small-text">
      {{ job.company }}, {{ formatDateRange(job.startDate, job.endDate, job.isCurrent) }}
    </p>
    <p class="prose">{{ job.description }}</p>
  </div>
</template>

<script setup lang="ts">
import type { WorkExperience } from '../../types/api'
import { formatDateRange } from '../../utils/date'

defineProps<{ jobs: WorkExperience[] }>()
</script>
