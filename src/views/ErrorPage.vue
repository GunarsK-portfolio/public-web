<template>
  <div class="page">
    <PageHeader />
    <AppButton variant="main" to="/">Go to the home page</AppButton>
  </div>
</template>

<script setup lang="ts">
import AppButton from '../components/shared/AppButton.vue'
import PageHeader from '../components/shared/PageHeader.vue'
import { useSeoMeta } from '../composables/useSeoMeta'

// The 404 and 403 pages; each route names its own title
useSeoMeta({ noindex: true })
</script>
