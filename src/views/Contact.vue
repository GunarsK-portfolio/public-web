<template>
  <div class="page">
    <PageHeader />
    <div class="stack columns">
      <AppPanel>
        <form ref="form" class="stack" novalidate @submit.prevent="send">
          <AppField
            v-for="field in FIELDS"
            :key="field.name"
            v-model="values[field.name]"
            :name="field.name"
            :label="field.label"
            :type="field.type"
            :autocomplete="field.autocomplete"
            :error="errors[field.name]"
            :readonly="sending"
          />
          <!-- A trap for bots, which fill every field; people and screen readers never reach it -->
          <div class="visually-hidden" aria-hidden="true">
            <label>
              Website
              <input v-model="values.website" name="website" tabindex="-1" autocomplete="off" />
            </label>
          </div>
          <AppButton variant="main" type="submit" :loading="sending" class="contact__send">
            Send
          </AppButton>
        </form>
      </AppPanel>

      <AppPanel>
        <LoadState :loading="loading" :error="error" label="contact information" @retry="load">
          <div v-if="profile" class="stack">
            <ProfileLinks :profile="profile" />
            <AppFields :fields="[{ label: 'Location', value: profile.location }]" />
          </div>
        </LoadState>
      </AppPanel>
    </div>
  </div>
</template>

<script setup lang="ts">
import AppButton from '../components/shared/AppButton.vue'
import AppField from '../components/shared/AppField.vue'
import AppFields from '../components/shared/AppFields.vue'
import AppPanel from '../components/shared/AppPanel.vue'
import LoadState from '../components/shared/LoadState.vue'
import PageHeader from '../components/shared/PageHeader.vue'
import ProfileLinks from '../components/shared/ProfileLinks.vue'
import { api } from '../services'
import { useForm } from '../composables/useForm'
import { usePortfolioContent } from '../composables/usePortfolioContent'
import { useSeoMeta } from '../composables/useSeoMeta'
import { useToast } from '../composables/useToast'
import { email, maxLength, minLength, required } from '../utils/validation'

useSeoMeta({
  description:
    'Get in touch with me for collaboration opportunities, project inquiries, or technical discussions.',
})

const FIELDS = [
  { name: 'name', label: 'Name', type: 'text', autocomplete: 'name' },
  { name: 'email', label: 'Email', type: 'email', autocomplete: 'email' },
  { name: 'subject', label: 'Subject', type: 'text', autocomplete: 'off' },
  { name: 'message', label: 'Message', type: 'textarea', autocomplete: 'off' },
] as const

const { data: profile, loading, error, load } = usePortfolioContent('profile').profile
const toast = useToast()

// The length limits are messaging-api's; people leave the trap's `website` empty
const { form, values, errors, sending, submit } = useForm({
  fields: { name: '', email: '', subject: '', message: '', website: '' },
  rules: {
    name: [required('Name'), maxLength(255)],
    email: [required('Email'), email, maxLength(255)],
    subject: [required('Subject'), maxLength(500)],
    message: [required('Message'), minLength(10), maxLength(10000)],
  },
  submit: api.sendContactMessage,
})

const NOT_SENT = 'The message was not sent. Try again.'

const send = async () => {
  try {
    if (!(await submit())) return
    toast.clear(NOT_SENT)
    toast.success('Message sent.')
  } catch {
    toast.error(NOT_SENT)
  }
}
</script>

<style scoped>
.contact__send {
  align-self: flex-start;
}
</style>
