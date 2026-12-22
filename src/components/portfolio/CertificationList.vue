<template>
  <div v-for="cert in certifications" :key="cert.id" class="entry keep-together">
    <h3>
      <ExternalLink v-if="cert.credentialUrl" :href="cert.credentialUrl">{{
        cert.name
      }}</ExternalLink>
      <template v-else>{{ cert.name }}</template>
    </h3>
    <p class="small-text">{{ cert.issuer }}, {{ formatDate(cert.issueDate) }}</p>
  </div>
</template>

<script setup lang="ts">
import type { Certification } from '../../types/api'
import { formatDate } from '../../utils/date'
import ExternalLink from '../shared/ExternalLink.vue'

defineProps<{ certifications: Certification[] }>()
</script>
