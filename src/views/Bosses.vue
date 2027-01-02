<template>
  <div class="page">
    <PageHeader :title="MONSTERS[boss].name" />
    <div class="stack">
      <nav aria-label="Bosses">
        <ul class="inline-list">
          <li v-for="kind in BOSS_KINDS" :key="kind">
            <AppButton
              :to="{ name: 'Bosses', params: { id: kind } }"
              :aria-current="kind === boss ? 'page' : undefined"
            >
              {{ MONSTERS[kind].name }}
            </AppButton>
          </li>
        </ul>
      </nav>

      <div :key="boss" class="stack columns">
        <SpriteStage :kind="boss" :waits="photoOf !== boss" @settled="spriteOf = boss" />

        <div class="stack">
          <AppPanel class="stack">
            <AppFields :fields="facts" />
            <p>{{ BOSSES[boss].figure }}</p>
            <p>{{ BOSSES[boss].trick }}</p>
            <div>
              <AppButton variant="main" :to="{ name: 'Play', query: { fight: boss } }">
                Fight it
              </AppButton>
            </div>
          </AppPanel>

          <PhotoGallery
            :photos="photos"
            :name="MONSTERS[boss].name"
            @load.capture="settlePhoto"
            @error.capture="settlePhoto"
          />
        </div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import { useRoute } from 'vue-router'
import SpriteStage from '../components/bosses/SpriteStage.vue'
import AppButton from '../components/shared/AppButton.vue'
import AppFields from '../components/shared/AppFields.vue'
import AppPanel from '../components/shared/AppPanel.vue'
import PageHeader from '../components/shared/PageHeader.vue'
import PhotoGallery from '../components/shared/PhotoGallery.vue'
import { useSeoMeta } from '../composables/useSeoMeta'
import { BOSSES, photosOf } from '../game/rules/bosses'
import { MONSTERS } from '../game/rules/monsters'
import { BOSS_KINDS, type BossKind } from '../game/world/bosses'
import { formatDate } from '../utils/date'

// The first one where the address names none; the page stays from one to the next
const route = useRoute()
const boss = computed(() => {
  // The router takes an id in any case
  const id = String(route.params.id).toLowerCase()
  return BOSS_KINDS.find((kind) => kind === id) ?? BOSS_KINDS[0]
})

// Whose first photo and whose sprite are in, or have failed: the photo loads first, then the sprite, then the other photos
const photoOf = ref<BossKind>()
const spriteOf = ref<BossKind>()
const photos = computed(() => {
  const all = photosOf(boss.value)
  return spriteOf.value === boss.value ? all : all.slice(0, 1)
})
// One of the boss just left may still come in, off the page
const settlePhoto = ({ target }: Event) => {
  if ((target as Node).isConnected) photoOf.value = boss.value
}

const facts = computed(() => [
  { label: 'Creature', value: MONSTERS[boss.value].base },
  { label: 'Painted', value: formatDate(BOSSES[boss.value].painted) },
])

useSeoMeta({
  title: () => MONSTERS[boss.value].name,
  description: () => BOSSES[boss.value].trick,
  image: () => photosOf(boss.value)[0]?.url,
})
</script>
