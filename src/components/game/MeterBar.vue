<template>
  <div class="box meter-bar" v-bind="meterOf(name, value, max, min)">
    <div
      class="meter-bar__fill"
      :style="{ width: `${(100 * (value - min)) / (max - min)}%` }"
    ></div>
  </div>
</template>

<script setup lang="ts">
import { meterOf } from '../../utils/meter'

withDefaults(defineProps<{ name: string; min?: number; value: number; max: number }>(), {
  min: 0,
})
</script>

<style scoped>
.meter-bar {
  height: var(--bar-height);
}

/* The parent may set another colour */
.meter-bar__fill {
  height: 100%;
  background: var(--bar-colour, var(--accent));
}
</style>
