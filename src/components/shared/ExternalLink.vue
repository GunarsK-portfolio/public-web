<template>
  <a :href="href" target="_blank" rel="noopener noreferrer"><slot /></a>
</template>

<script setup lang="ts">
// A link to another site, opened in a new tab that gets no handle on this page
defineProps<{ href: string }>()
</script>
