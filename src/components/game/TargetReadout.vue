<template>
  <div class="target-readout" role="status">
    <template v-if="target">
      <p class="heading">{{ target.title }}</p>
      <p v-if="target.about" class="small-text">{{ target.about }}</p>
    </template>
  </div>
</template>

<script setup lang="ts">
import type { Titled } from '../../game/types'

defineProps<{ target: Titled | undefined }>()
</script>

<style scoped>
.target-readout {
  text-align: center;
  text-shadow: var(--shadow-text);
}
</style>
