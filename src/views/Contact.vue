<template>
  <n-space vertical size="large" class="section-wrapper">
    <n-button text @click="goBack">
      <template #icon>
        <n-icon><ArrowBackOutline /></n-icon>
      </template>
      Back
    </n-button>

    <n-page-header title="Contact Me" subtitle="Let's connect and discuss opportunities">
    </n-page-header>

    <n-grid :x-gap="24" :y-gap="24" :cols="1" :l="2">
      <n-grid-item>
        <n-card title="Send a Message" class="card-hoverable-subtle contacts-card">
          <form ref="form" novalidate @submit.prevent="send">
            <n-form-item
              v-for="field in FIELDS"
              :key="field.name"
              :label="field.label"
              :feedback="errors[field.name]"
              :validation-status="errors[field.name] ? 'error' : undefined"
            >
              <n-input
                v-model:value="values[field.name]"
                :type="field.type"
                :placeholder="field.placeholder"
                :autosize="field.type === 'textarea' ? { minRows: 6, maxRows: 12 } : undefined"
                :input-props="{ name: field.name }"
                :disabled="sending"
              />
            </n-form-item>

            <n-button type="primary" attr-type="submit" :loading="sending">
              <template #icon>
                <n-icon><SendOutline /></n-icon>
              </template>
              Send Message
            </n-button>
          </form>
        </n-card>
      </n-grid-item>

      <n-grid-item>
        <n-space vertical size="large">
          <n-card title="Contact Information">
            <LoadState :loading="loading" :error="error" label="contact information" @retry="load">
              <n-space vertical size="large">
                <n-space v-if="profile.email" align="center">
                  <n-icon size="24" color="#2080f0">
                    <MailOutline />
                  </n-icon>
                  <n-space vertical size="small">
                    <n-text strong>Email</n-text>
                    <n-text depth="3">{{ profile.email }}</n-text>
                  </n-space>
                </n-space>

                <n-divider v-if="profile.email && profile.location" />

                <n-space v-if="profile.location" align="center">
                  <n-icon size="24" color="#2080f0">
                    <LocationOutline />
                  </n-icon>
                  <n-space vertical size="small">
                    <n-text strong>Location</n-text>
                    <n-text depth="3">{{ profile.location }}</n-text>
                  </n-space>
                </n-space>

                <n-divider
                  v-if="(profile.github || profile.linkedin) && (profile.email || profile.location)"
                />

                <n-space v-if="profile.github || profile.linkedin" vertical size="small">
                  <n-text strong>Social Media</n-text>
                  <n-space>
                    <n-button
                      v-if="profile.github"
                      circle
                      secondary
                      tag="a"
                      :href="profile.github"
                      target="_blank"
                      rel="noopener noreferrer"
                      aria-label="GitHub profile"
                    >
                      <template #icon>
                        <n-icon size="20"><LogoGithub /></n-icon>
                      </template>
                    </n-button>
                    <n-button
                      v-if="profile.linkedin"
                      circle
                      secondary
                      tag="a"
                      :href="profile.linkedin"
                      target="_blank"
                      rel="noopener noreferrer"
                      aria-label="LinkedIn profile"
                    >
                      <template #icon>
                        <n-icon size="20"><LogoLinkedin /></n-icon>
                      </template>
                    </n-button>
                  </n-space>
                </n-space>
              </n-space>
            </LoadState>
          </n-card>

          <n-card title="Response Time">
            <n-text>
              I typically respond to messages within 24-48 hours. For urgent inquiries, please reach
              out via email directly.
            </n-text>
          </n-card>
        </n-space>
      </n-grid-item>
    </n-grid>
  </n-space>
</template>

<script setup>
import { useRouter } from 'vue-router'
import {
  NSpace,
  NPageHeader,
  NButton,
  NIcon,
  NGrid,
  NGridItem,
  NCard,
  NFormItem,
  NInput,
  NText,
  NDivider,
} from 'naive-ui'
import {
  ArrowBackOutline,
  SendOutline,
  MailOutline,
  LocationOutline,
  LogoGithub,
  LogoLinkedin,
} from '@vicons/ionicons5'
import { api } from '../services'
import LoadState from '../components/shared/LoadState.vue'
import { useForm } from '../composables/useForm'
import { usePortfolioContent } from '../composables/usePortfolioContent'
import { useSeoMeta } from '../composables/useSeoMeta'
import { useToast } from '../composables/useToast'
import { required, email, minLength } from '../utils/validation'

useSeoMeta({
  title: 'Contact',
  description:
    'Get in touch with me for collaboration opportunities, project inquiries, or technical discussions.',
  path: '/contact',
})

const router = useRouter()

// Safe navigation - go to home if no history
const goBack = () => {
  if (window.history.length > 1) {
    router.back()
  } else {
    router.push('/')
  }
}

const FIELDS = [
  { name: 'name', label: 'Name', type: 'text', placeholder: 'Your name' },
  { name: 'email', label: 'Email', type: 'text', placeholder: 'your.email@example.com' },
  { name: 'subject', label: 'Subject', type: 'text', placeholder: 'What is this about?' },
  { name: 'message', label: 'Message', type: 'textarea', placeholder: 'Your message...' },
]

const { data: profile, loading, error, load } = usePortfolioContent('profile').profile
const toast = useToast()

const { form, values, errors, sending, submit } = useForm({
  fields: { name: '', email: '', subject: '', message: '' },
  rules: {
    name: [required('Name')],
    email: [required('Email'), email],
    subject: [required('Subject')],
    message: [required('Message'), minLength(10)],
  },
  submit: api.sendContactMessage,
})

const send = async () => {
  try {
    if (await submit()) toast.success('Message sent successfully! I will get back to you soon.')
  } catch {
    toast.error('Failed to send message. Please try again.')
  }
}
</script>

<style scoped>
.contacts-card {
  padding: 16px;
}
</style>
