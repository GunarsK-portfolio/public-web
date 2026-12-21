<template>
  <div class="page">
    <div class="resume__bar screen-only">
      <AppButton variant="main" :disabled="!complete" @click="print">Save as PDF</AppButton>
    </div>

    <LoadState :loading="!settled" error="" label="resume">
      <AppPanel as="article" aria-labelledby="resume-name">
        <LoadState
          :loading="resume.profile.loading"
          :error="resume.profile.error"
          label="profile"
          @retry="resume.profile.load"
        >
          <template v-if="profile">
            <h1 id="resume-name">{{ profile.name }}</h1>
            <ProfileLinks :profile="profile" class="resume__contact">
              <li>
                <RouterLink :to="contactForm" :data-print="contactFormUrl">Contact form</RouterLink>
              </li>
            </ProfileLinks>
            <AppFields
              class="resume__fields"
              :fields="[
                { label: 'Title', value: profile.title },
                { label: 'Years of experience', value: years },
                { label: 'Location', value: profile.location },
                { label: 'Specialty', value: profile.specialty },
                { label: 'Interests', value: profile.interests },
              ]"
            />
            <p v-if="profile.bio" class="prose resume__bio">{{ profile.bio }}</p>
          </template>
        </LoadState>

        <div class="columns">
          <div>
            <section>
              <h2 class="resume__heading">Experience</h2>
              <LoadState
                :loading="resume.experience.loading"
                :error="resume.experience.error"
                label="experience"
                @retry="resume.experience.load"
              >
                <div
                  v-for="job in resume.experience.data"
                  :key="job.id"
                  class="resume__entry keep-together"
                >
                  <h3>{{ job.position }}</h3>
                  <p class="resume__meta">
                    {{ job.company }},
                    {{ formatDateRange(job.startDate, job.endDate, job.isCurrent) }}
                  </p>
                  <p class="prose">{{ job.description }}</p>
                </div>
              </LoadState>
            </section>

            <section>
              <h2 class="resume__heading">Projects</h2>
              <LoadState
                :loading="resume.projects.loading"
                :error="resume.projects.error"
                label="projects"
                @retry="resume.projects.load"
              >
                <div
                  v-for="project in resume.projects.data"
                  :key="project.id"
                  class="resume__entry keep-together"
                >
                  <h3>
                    <RouterLink :to="{ name: 'ProjectDetail', params: { slug: project.slug } }">
                      {{ project.title }}
                    </RouterLink>
                  </h3>
                  <p class="prose">{{ project.description }}</p>
                  <p v-if="project.technologies?.length" class="resume__meta">
                    {{ project.technologies.map((tech) => tech.skill).join(', ') }}
                  </p>
                </div>
              </LoadState>
            </section>
          </div>

          <div>
            <section>
              <h2 class="resume__heading">Skills</h2>
              <LoadState
                :loading="resume.skills.loading"
                :error="resume.skills.error"
                label="skills"
                @retry="resume.skills.load"
              >
                <dl class="resume__skills">
                  <div v-for="group in skillGroups" :key="group.name" class="keep-together">
                    <dt>{{ group.name }}</dt>
                    <dd>{{ group.skills.join(', ') }}</dd>
                  </div>
                </dl>
              </LoadState>
            </section>

            <section>
              <h2 class="resume__heading">Certifications</h2>
              <LoadState
                :loading="resume.certifications.loading"
                :error="resume.certifications.error"
                label="certifications"
                @retry="resume.certifications.load"
              >
                <div
                  v-for="cert in resume.certifications.data"
                  :key="cert.id"
                  class="resume__entry keep-together"
                >
                  <h3>
                    <ExternalLink v-if="cert.credentialUrl" :href="cert.credentialUrl">{{
                      cert.name
                    }}</ExternalLink>
                    <template v-else>{{ cert.name }}</template>
                  </h3>
                  <p class="resume__meta">{{ cert.issuer }}, {{ formatDate(cert.issueDate) }}</p>
                </div>
              </LoadState>
            </section>
          </div>
        </div>
      </AppPanel>
    </LoadState>
  </div>
</template>

<script setup lang="ts">
import { computed, reactive, ref, watch } from 'vue'
import { RouterLink, useRouter } from 'vue-router'
import AppButton from '../components/shared/AppButton.vue'
import AppFields from '../components/shared/AppFields.vue'
import AppPanel from '../components/shared/AppPanel.vue'
import ExternalLink from '../components/shared/ExternalLink.vue'
import LoadState from '../components/shared/LoadState.vue'
import ProfileLinks from '../components/shared/ProfileLinks.vue'
import { usePortfolioContent } from '../composables/usePortfolioContent'
import { useSeoMeta } from '../composables/useSeoMeta'
import { formatDate, formatDateRange, yearsOfExperience } from '../utils/date'
import { SITE } from '../site'

useSeoMeta()

const resume = reactive(
  usePortfolioContent('profile', 'experience', 'projects', 'skills', 'certifications')
)

const answered = computed(() => Object.values(resume).every((part) => !part.loading))

// Shown once every part has answered, so nothing moves as they arrive; a later retry reloads its section in place
const settled = ref(false)
watch(
  answered,
  (done) => {
    if (done) settled.value = true
  },
  { immediate: true }
)

const profile = computed(() => resume.profile.data)
const years = computed(() => yearsOfExperience(resume.experience.data ?? []))

// The API orders skills by type id; the page orders the types by their own displayOrder
const skillGroups = computed(() => {
  const groups = new Map<number, { name: string; order: number; skills: string[] }>()
  for (const skill of resume.skills.data ?? []) {
    const group = groups.get(skill.skillTypeId) ?? {
      name: skill.type,
      // public-api leaves out a displayOrder of 0
      order: skill.skillType?.displayOrder ?? 0,
      skills: [],
    }
    group.skills.push(skill.skill)
    groups.set(skill.skillTypeId, group)
  }
  return [...groups.values()].sort((a, b) => a.order - b.order)
})

const contactForm = useRouter().resolve({ name: 'Contact' })
// A printed page needs the form's full address
const contactFormUrl = `${SITE.url}${contactForm.href}`

// A PDF is saved only with every section in it, never mid-load or with a failed one
const complete = computed(
  () => answered.value && Object.values(resume).every((part) => !part.error)
)

const print = () => window.print()
</script>

<style scoped>
.resume__bar {
  display: flex;
  justify-content: flex-end;
  margin-bottom: var(--space-4);
}

.resume__contact {
  margin-top: var(--space-3);
}

.resume__fields {
  margin-top: var(--space-5);
}

.resume__bio {
  margin-top: var(--space-5);
}

.resume__heading {
  margin: var(--space-6) 0 var(--space-1);
  padding-bottom: var(--space-2);
  border-bottom: var(--border-width) solid var(--accent);
  color: var(--accent);
}

.resume__entry {
  margin-top: var(--space-4);
}

.resume__entry p {
  margin-top: var(--space-1);
}

.resume__meta {
  color: var(--dim);
  font-size: var(--text-sm);
}

.resume__skills div {
  margin-top: var(--space-3);
}

.resume__skills dt {
  font-weight: 700;
}

.resume__skills dd {
  margin-top: var(--space-1);
}
</style>
