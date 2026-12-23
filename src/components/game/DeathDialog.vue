<template>
  <AppDialog v-model:open="open" title="You died">
    <ul class="inline-list">
      <li><AppButton variant="main" @click="open = false">Rise again</AppButton></li>
      <li><AppButton @click="emit('newRun')">New run</AppButton></li>
    </ul>
  </AppDialog>
</template>

<script setup lang="ts">
import AppButton from '../shared/AppButton.vue'
import AppDialog from '../shared/AppDialog.vue'

// Closed in any way but a new run, he rises
const open = defineModel<boolean>('open', { required: true })

const emit = defineEmits<{ newRun: [] }>()
</script>
