<template>
  <AppDialog open :title="title" @update:open="emit('close')">
    <div ref="body" @click.capture="openInNewTab">
      <AppButton v-if="content === 'miniatures'" :to="{ name: 'Miniatures' }">
        Open the miniatures
      </AppButton>
      <LoadState
        v-else
        :loading="part.loading"
        :error="part.error"
        :label="PARTS[content]"
        @retry="part.load"
      >
        <template v-if="content === 'intro'">
          <p class="heading">{{ profile?.name }}</p>
          <p>{{ profile?.title }}</p>
          <p class="small-text">{{ profile?.location }}</p>
        </template>
        <p v-else-if="content === 'about'" class="prose">{{ profile?.bio }}</p>
        <SkillList v-else-if="content === 'skills'" :skills="portfolio.skills.data ?? []" />
        <ExperienceList
          v-else-if="content === 'experience'"
          :jobs="portfolio.experience.data ?? []"
        />
        <CertificationList
          v-else-if="content === 'certifications'"
          :certifications="portfolio.certifications.data ?? []"
        />
        <div v-else-if="content === 'contact' && profile" class="stack">
          <ProfileLinks :profile="profile">
            <li><RouterLink :to="{ name: 'Contact' }">Contact form</RouterLink></li>
          </ProfileLinks>
          <div><AppButton @click="emit('newRun')">New run</AppButton></div>
        </div>
        <div v-else-if="shown && isCaseStudy" class="stack">
          <ProjectLinks :project="shown" />
          <ProjectContent :project="shown" />
        </div>
        <div v-else-if="shown" class="stack">
          <p class="prose">{{ shown.description }}</p>
          <TechnologyTags :project="shown" />
          <div>
            <AppButton variant="main" @click="readCaseStudy">Read the case study</AppButton>
          </div>
        </div>
        <AppButton v-else :to="{ name: 'Projects' }">Open the projects</AppButton>
      </LoadState>
    </div>
  </AppDialog>
</template>

<script setup lang="ts">
import { computed, nextTick, reactive, ref, useTemplateRef } from 'vue'
import { RouterLink } from 'vue-router'
import CertificationList from '../portfolio/CertificationList.vue'
import ExperienceList from '../portfolio/ExperienceList.vue'
import ProjectContent from '../portfolio/ProjectContent.vue'
import ProjectLinks from '../portfolio/ProjectLinks.vue'
import SkillList from '../portfolio/SkillList.vue'
import TechnologyTags from '../portfolio/TechnologyTags.vue'
import AppButton from '../shared/AppButton.vue'
import AppDialog from '../shared/AppDialog.vue'
import LoadState from '../shared/LoadState.vue'
import ProfileLinks from '../shared/ProfileLinks.vue'
import { featuredOf, usePortfolioContent } from '../../composables/usePortfolioContent'
import type { PanelId } from '../../game/world/level'
import { SUBJECTS } from '../../game/world/names'
import { focusRegion } from '../../utils/focus'
import { NEW_TAB } from '../../utils/newTab'

// What an object of the level holds of the portfolio
const props = defineProps<{
  content: PanelId
  // Which featured project a chest holds
  project?: number | undefined
}>()

const emit = defineEmits<{ close: []; newRun: [] }>()

// The portfolio's own page about itself is "How this was built"
const OWN_SLUG = 'portfolio'

const PARTS = {
  intro: 'profile',
  about: 'profile',
  contact: 'profile',
  skills: 'skills',
  experience: 'experience',
  certifications: 'certifications',
  project: 'projects',
  built: 'projects',
} as const

const portfolio = reactive(usePortfolioContent())
const part = computed(
  () => portfolio[props.content === 'miniatures' ? 'projects' : PARTS[props.content]]
)
const profile = computed(() => portfolio.profile.data)

// The chest's project, or the drafting table's
const shown = computed(() => {
  const projects = portfolio.projects.data
  if (props.content === 'built') return projects?.find(({ slug }) => slug === OWN_SLUG)
  return props.project === undefined ? undefined : featuredOf(projects)[props.project]
})
const title = computed(() =>
  props.content === 'project' && shown.value ? shown.value.title : SUBJECTS[props.content]
)

const body = useTemplateRef('body')
const isCaseStudy = ref(props.content === 'built')

// The button goes, so the focus waits at the top of what it opened
const readCaseStudy = async () => {
  isCaseStudy.value = true
  await nextTick()
  const dialog = body.value?.closest('dialog')
  if (!body.value || !dialog) return
  focusRegion(body.value)
  // Focus leaves the scroll where the button stood
  dialog.scrollTop = 0
}

// Leaving this page would end the run, so its links and the texts' own all stay clear of it
const openInNewTab = ({ target }: Event) => {
  if (!(target instanceof Element)) return
  const link = target.closest('a:not([href^="mailto:"])')
  // Attributes, since a link in a diagram is SVG and has no such properties to set
  for (const [name, value] of Object.entries(NEW_TAB)) link?.setAttribute(name, value)
}
</script>
