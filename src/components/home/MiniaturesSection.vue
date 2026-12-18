<template>
  <n-space id="miniatures" vertical :size="32" class="hero-section-wrapper">
    <h2 class="hero-title">Miniature Painting</h2>

    <n-divider />

    <n-text class="miniatures-description">
      Beyond coding, I enjoy painting miniatures from various tabletop games and fantasy worlds.
      Each project is a study in patience, technique, and bringing tiny characters to life.
    </n-text>

    <LoadState :loading="loading" :error="error" label="miniatures" @retry="load">
      <n-grid :x-gap="24" :y-gap="24" cols="1 512:2 768:3">
        <n-grid-item v-for="(theme, index) in themes" :key="theme.id">
          <n-card
            hoverable
            class="card-hoverable"
            tabindex="0"
            role="article"
            :aria-label="`View ${theme.name} miniatures`"
            @click="$router.push(`/miniatures/themes/${theme.id}`)"
            @keydown.enter="$router.push(`/miniatures/themes/${theme.id}`)"
          >
            <template #cover>
              <img
                :src="theme.coverImageFile?.url"
                :alt="theme.name"
                class="image-card-cover"
                :loading="index === 0 ? 'eager' : 'lazy'"
                width="400"
                height="200"
              />
            </template>
            <n-space vertical :size="8" align="center">
              <n-text strong class="miniature-name">{{ theme.name }}</n-text>
            </n-space>
          </n-card>
        </n-grid-item>
      </n-grid>
    </LoadState>

    <n-space justify="center" class="miniatures-button">
      <router-link v-slot="{ navigate }" to="/miniatures" custom>
        <n-button type="primary" size="large" tag="a" @click="navigate"> View All Themes </n-button>
      </router-link>
    </n-space>
  </n-space>
</template>

<script setup>
import { NSpace, NDivider, NText, NGridItem, NCard, NButton, NGrid } from 'naive-ui'
import LoadState from '../shared/LoadState.vue'
import { api } from '../../services'
import { useApiData } from '../../composables/useApiData'

const { data: themes, loading, error, load } = useApiData(api.getMiniatureThemes)
</script>

<style scoped>
.miniatures-description {
  font-size: 16px;
  line-height: 1.6;
  text-align: center;
}

.miniature-name {
  font-size: 18px;
}

.miniatures-button {
  margin-top: 16px;
}

@media (max-width: 480px) {
  .miniatures-description {
    font-size: 14px;
  }
}
</style>
