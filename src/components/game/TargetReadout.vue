<template>
  <div class="target-readout" :class="{ 'target-readout--final': target?.isFinal }" role="status">
    <template v-if="target">
      <p class="heading">{{ target.title }}</p>
      <p v-if="target.about" class="small-text">{{ target.about }}</p>
      <!-- No figure as text: a status is read out, and this one changes with every blow -->
      <MeterBar
        v-if="target.health !== undefined && target.maxHealth"
        name="Health"
        :value="target.health"
        :max="target.maxHealth"
        class="target-readout__health"
      />
    </template>
  </div>
</template>

<script setup lang="ts">
import MeterBar from './MeterBar.vue'
import type { Target } from '../../game/types'

defineProps<{ target: Target | undefined }>()
</script>

<style scoped>
.target-readout {
  text-align: center;
  text-shadow: var(--shadow-text);
}

.target-readout--final {
  --readout-width: 21rem;
}

.target-readout__health {
  --bar-colour: var(--bad);

  width: min(var(--readout-width), 100%);
  margin: var(--space-1) auto 0;
}
</style>
