<template>
  <n-space vertical size="large" class="section-wrapper">
    <n-button text @click="goBack">
      <template #icon>
        <n-icon><ArrowBackOutline /></n-icon>
      </template>
      Back
    </n-button>

    <n-page-header title="Miniature Painting" subtitle="My painting projects organized by theme">
    </n-page-header>

    <LoadState :loading="loading" :error="error" label="miniature themes" @retry="load">
      <n-grid :x-gap="24" :y-gap="24" cols="1 512:2 768:3">
        <n-grid-item v-for="theme in themes" :key="theme.id">
          <n-card
            hoverable
            class="card-hoverable theme-card"
            tabindex="0"
            role="link"
            :aria-label="`View ${theme.name} miniatures`"
            @click="$router.push(`/miniatures/themes/${theme.id}`)"
            @keydown.enter="$router.push(`/miniatures/themes/${theme.id}`)"
          >
            <template #cover>
              <img
                :src="theme.coverImageFile?.url"
                :alt="theme.name"
                class="image-card-cover"
                loading="lazy"
                width="400"
                height="200"
              />
            </template>
            <n-space vertical :size="8" align="center">
              <n-text strong class="theme-name">{{ theme.name }}</n-text>
              <n-text v-if="theme.description" depth="3" class="theme-description">
                {{ theme.description }}
              </n-text>
            </n-space>
          </n-card>
        </n-grid-item>
      </n-grid>
    </LoadState>
  </n-space>
</template>

<script setup>
import { useRouter } from 'vue-router'
import { NSpace, NPageHeader, NButton, NIcon, NCard, NText, NGrid, NGridItem } from 'naive-ui'
import { ArrowBackOutline } from '@vicons/ionicons5'
import { api } from '../services'
import LoadState from '../components/shared/LoadState.vue'
import { useApiData } from '../composables/useApiData'
import { useSeoMeta } from '../composables/useSeoMeta'

useSeoMeta({
  title: 'Miniatures',
  description:
    'Explore my miniature painting projects organized by theme, featuring fantasy, sci-fi, and historical miniatures.',
  path: '/miniatures',
})

const router = useRouter()
const { data: themes, loading, error, load } = useApiData(api.getMiniatureThemes)

// Safe navigation - go to home if no history
const goBack = () => {
  if (window.history.length > 1) {
    router.back()
  } else {
    router.push('/')
  }
}
</script>

<style scoped>
.theme-name {
  font-size: 18px;
}

.theme-description {
  font-size: 14px;
  text-align: center;
}
</style>
