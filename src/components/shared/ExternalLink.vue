<template>
  <a :href="href" v-bind="NEW_TAB"><slot /></a>
</template>

<script setup lang="ts">
import { NEW_TAB } from '../../utils/newTab'

// A link to another site
defineProps<{ href: string }>()
</script>
