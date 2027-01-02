<template>
  <LinkCard
    :to="{ name: 'Bosses', params: { id: boss } }"
    :title="MONSTERS[boss].name"
    :image="photosOf(boss)[0]?.url"
    ratio="3 / 4"
  >
    <p>{{ BOSSES[boss].figure }}</p>
    <div v-if="isWon"><AppTag tone="accent">Won</AppTag></div>
  </LinkCard>
</template>

<script setup lang="ts">
import AppTag from '../shared/AppTag.vue'
import LinkCard from '../shared/LinkCard.vue'
import { BOSSES, photosOf } from '../../game/rules/bosses'
import { MONSTERS } from '../../game/rules/monsters'
import type { BossKind } from '../../game/world/bosses'

defineProps<{ boss: BossKind; isWon: boolean }>()
</script>
