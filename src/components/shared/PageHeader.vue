<template>
  <header class="page-header">
    <RouterLink v-if="back" :to="back.to" class="page-header__back">
      <ArrowBackOutline class="icon" aria-hidden="true" />
      {{ back.label }}
    </RouterLink>
    <div class="page-header__row">
      <h1 class="page-header__title">{{ title }}</h1>
      <div v-if="$slots.actions" class="page-header__actions"><slot name="actions" /></div>
    </div>
  </header>
</template>

<script setup lang="ts">
import { RouterLink, type RouteLocationRaw } from 'vue-router'
import { ArrowBackOutline } from '@vicons/ionicons5'

defineProps<{
  title: string
  // The parent page, named, since history.back() differs by visit
  back?: { to: RouteLocationRaw; label: string }
}>()
</script>

<style scoped>
.page-header {
  margin-bottom: var(--space-6);
}

.page-header__back {
  display: inline-flex;
  align-items: center;
  gap: var(--space-2);
  min-height: var(--control-size);
  font-family: var(--font-ui);
}

.page-header__row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: var(--space-4);
}

.page-header__title {
  margin: 0;
}

.page-header__actions {
  display: flex;
  flex-wrap: wrap;
  gap: var(--space-3);
}
</style>
