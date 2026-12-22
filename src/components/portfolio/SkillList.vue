<template>
  <dl class="skill-list">
    <div v-for="group in groups" :key="group.name" class="keep-together">
      <dt>{{ group.name }}</dt>
      <dd>{{ group.skills.join(', ') }}</dd>
    </div>
  </dl>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import type { Skill } from '../../types/api'

const props = defineProps<{ skills: Skill[] }>()

// The API orders skills by type id; the list orders the types by their own displayOrder
const groups = computed(() => {
  const byType = new Map<number, { name: string; order: number; skills: string[] }>()
  for (const skill of props.skills) {
    const group = byType.get(skill.skillTypeId) ?? {
      name: skill.type,
      // public-api leaves out a displayOrder of 0
      order: skill.skillType?.displayOrder ?? 0,
      skills: [],
    }
    group.skills.push(skill.skill)
    byType.set(skill.skillTypeId, group)
  }
  return [...byType.values()].sort((a, b) => a.order - b.order)
})
</script>

<style scoped>
.skill-list div {
  margin-top: var(--space-3);
}

.skill-list dt {
  font-weight: 700;
}

.skill-list dd {
  margin-top: var(--space-1);
}
</style>
