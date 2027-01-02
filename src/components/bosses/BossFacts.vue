<template>
  <AppFields :fields="facts" />
  <p>{{ BOSSES[boss].figure }}</p>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import AppFields from '../shared/AppFields.vue'
import { BOSSES } from '../../game/rules/bosses'
import { MONSTERS } from '../../game/rules/monsters'
import type { BossKind } from '../../game/world/bosses'
import { formatDate } from '../../utils/date'

// The painted miniature a boss is made from
const props = defineProps<{ boss: BossKind }>()

const facts = computed(() => [
  { label: 'Creature', value: MONSTERS[props.boss].base },
  { label: 'Painted', value: formatDate(BOSSES[props.boss].painted) },
])
</script>
