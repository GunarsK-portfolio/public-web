<template>
  <AppDialog v-model:open="open" title="Menu">
    <ul class="inline-list">
      <li><AppButton variant="main" @click="emit('newRun')">New run</AppButton></li>
      <li>
        <AppButton @click="sound = !sound">
          {{ sound ? 'Turn sound off' : 'Turn sound on' }}
        </AppButton>
      </li>
    </ul>
  </AppDialog>
</template>

<script setup lang="ts">
import AppButton from '../shared/AppButton.vue'
import AppDialog from '../shared/AppDialog.vue'

const open = defineModel<boolean>('open', { required: true })
const sound = defineModel<boolean>('sound', { required: true })

const emit = defineEmits<{ newRun: [] }>()
</script>
