<template>
  <n-space id="resume" vertical :size="32" class="hero-section-wrapper">
    <h2 class="hero-title">Resume</h2>

    <n-divider />

    <!-- Work Experience -->
    <h3 class="section-title">Work Experience</h3>

    <LoadState
      :loading="experienceLoading"
      :error="experienceError"
      label="work experience"
      @retry="loadExperience"
    >
      <n-timeline>
        <n-timeline-item
          v-for="exp in experience"
          :key="exp.id"
          :title="exp.position"
          :time="formatDateRange(exp.startDate, exp.endDate, exp.isCurrent)"
        >
          <n-card size="small" class="card-hoverable-subtle resume-card">
            <n-space vertical :size="8">
              <n-text strong class="resume-company">{{ exp.company }}</n-text>
              <n-text class="resume-description">{{ exp.description }}</n-text>
            </n-space>
          </n-card>
        </n-timeline-item>
      </n-timeline>
    </LoadState>

    <n-divider />

    <!-- Certifications -->
    <h3 class="section-title">Certifications</h3>

    <LoadState
      :loading="certificationsLoading"
      :error="certificationsError"
      label="certifications"
      @retry="loadCertifications"
    >
      <n-grid cols="1 512:2 768:3" :x-gap="16" :y-gap="16">
        <n-grid-item v-for="cert in certifications" :key="cert.id">
          <n-card size="small" hoverable class="card-hoverable resume-card">
            <n-space vertical :size="8">
              <n-text strong class="resume-cert-name">{{ cert.name }}</n-text>
              <n-text depth="3" class="resume-cert-issuer">{{ cert.issuer }}</n-text>
              <n-text depth="3" class="resume-cert-date">
                Issued: {{ formatDate(cert.issueDate) }}
              </n-text>
              <n-button
                v-if="cert.credentialUrl"
                text
                type="primary"
                tag="a"
                :href="cert.credentialUrl"
                target="_blank"
                rel="noopener noreferrer"
              >
                View Credential
              </n-button>
            </n-space>
          </n-card>
        </n-grid-item>
      </n-grid>
    </LoadState>
  </n-space>
</template>

<script setup>
import {
  NSpace,
  NButton,
  NDivider,
  NTimeline,
  NTimelineItem,
  NCard,
  NText,
  NGrid,
  NGridItem,
} from 'naive-ui'
import LoadState from '../shared/LoadState.vue'
import { usePortfolioContent } from '../../composables/usePortfolioContent'
import { formatDate, formatDateRange } from '../../utils/date'

const content = usePortfolioContent('experience', 'certifications')
const {
  data: experience,
  loading: experienceLoading,
  error: experienceError,
  load: loadExperience,
} = content.experience
const {
  data: certifications,
  loading: certificationsLoading,
  error: certificationsError,
  load: loadCertifications,
} = content.certifications
</script>

<style scoped>
.resume-card {
  padding: 16px;
}

.resume-company,
.resume-cert-name {
  font-size: 16px;
}

.resume-description {
  font-size: 14px;
  white-space: pre-line;
}

.resume-cert-issuer,
.resume-cert-date {
  font-size: 14px;
  opacity: 0.8;
}
</style>
