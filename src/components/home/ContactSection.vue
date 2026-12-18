<template>
  <n-space id="contact" vertical :size="32" class="hero-section-wrapper">
    <h2 class="hero-title">Get In Touch</h2>

    <n-divider />

    <n-text class="contact-text">
      I'm always interested in hearing about new opportunities and interesting projects.
    </n-text>

    <LoadState :loading="loading" :error="error" label="contact information" @retry="load">
      <n-space vertical :size="16" class="contact-cards">
        <n-card>
          <n-space align="center" :size="12">
            <n-icon size="24"><MailOutline /></n-icon>
            <n-text>{{ profile.email }}</n-text>
          </n-space>
        </n-card>

        <n-space
          v-if="profile.github || profile.linkedin"
          justify="center"
          :size="16"
          class="contact-buttons"
        >
          <n-button
            v-if="profile.github"
            circle
            size="large"
            tag="a"
            :href="profile.github"
            target="_blank"
            rel="noopener noreferrer"
            aria-label="GitHub profile"
          >
            <template #icon>
              <n-icon size="24"><LogoGithub /></n-icon>
            </template>
          </n-button>

          <n-button
            v-if="profile.linkedin"
            circle
            size="large"
            tag="a"
            :href="profile.linkedin"
            target="_blank"
            rel="noopener noreferrer"
            aria-label="LinkedIn profile"
          >
            <template #icon>
              <n-icon size="24"><LogoLinkedin /></n-icon>
            </template>
          </n-button>
        </n-space>
      </n-space>

      <n-divider>OR</n-divider>

      <n-space justify="center">
        <n-button type="primary" size="large" @click="$router.push('/contact')">
          Send Me a Message →
        </n-button>
      </n-space>
    </LoadState>
  </n-space>
</template>

<script setup>
import { NSpace, NDivider, NText, NCard, NButton, NIcon } from 'naive-ui'
import { MailOutline, LogoGithub, LogoLinkedin } from '@vicons/ionicons5'
import LoadState from '../shared/LoadState.vue'
import { usePortfolioContent } from '../../composables/usePortfolioContent'

const { data: profile, loading, error, load } = usePortfolioContent('profile').profile
</script>

<style scoped>
.contact-text {
  font-size: 16px;
}

.contact-cards {
  width: 100%;
}
</style>
