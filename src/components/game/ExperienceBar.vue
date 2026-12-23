<template>
  <AppTooltip :text="`${NAME} ${figure}`" tap="brief" class="experience-bar">
    <span class="heading experience-bar__level">Level {{ level }}</span>
    <MeterBar
      :name="NAME"
      tabindex="0"
      :min="span.levelEnd === undefined ? 0 : span.levelStart"
      :value="experience"
      :max="span.levelEnd ?? experience"
      :aria-valuetext="figure"
    />
  </AppTooltip>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import MeterBar from './MeterBar.vue'
import AppTooltip from '../shared/AppTooltip.vue'
import { spanOf } from '../../game/rules/levels'
import { figureOf } from '../../utils/meter'

const props = defineProps<{ level: number; experience: number }>()

const NAME = 'Experience'

const span = computed(() => spanOf(props.level))
const figure = computed(() => figureOf(props.experience, span.value.levelEnd))
</script>

<style scoped>
.experience-bar {
  flex-direction: column;
}

.experience-bar__level {
  font-size: var(--text-md);
  text-shadow: var(--shadow-text);
}
</style>
