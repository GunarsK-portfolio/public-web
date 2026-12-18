<template>
  <div class="resume-page">
    <div class="resume-page__bar screen-only">
      <AppButton variant="main" :disabled="!complete" @click="print">Save as PDF</AppButton>
    </div>

    <AppPanel as="article" aria-labelledby="resume-name">
      <LoadState
        :loading="resume.profile.loading"
        :error="resume.profile.error"
        label="profile"
        @retry="resume.profile.load"
      >
        <template v-if="profile">
          <h1 id="resume-name" class="resume__name">{{ profile.name }}</h1>
          <ul class="resume__contact">
            <li v-if="profile.email">
              <a :href="`mailto:${profile.email}`">{{ profile.email }}</a>
            </li>
            <li v-for="link in profileLinks" :key="link.label">
              <a
                :href="link.href"
                :data-print="link.href"
                target="_blank"
                rel="noopener noreferrer"
                >{{ link.label }}</a
              >
            </li>
            <li>
              <RouterLink to="/contact" :data-print="contactFormUrl">Contact form</RouterLink>
            </li>
          </ul>
          <dl class="resume__fields">
            <div>
              <dt>Title</dt>
              <dd>{{ profile.title }}</dd>
            </div>
            <div v-if="years">
              <dt>Years of experience</dt>
              <dd>{{ years }}</dd>
            </div>
            <div v-if="profile.location">
              <dt>Location</dt>
              <dd>{{ profile.location }}</dd>
            </div>
          </dl>
          <p class="resume__bio">{{ profile.tagline }}</p>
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
                <h3 class="resume__title">{{ job.position }}</h3>
                <p class="resume__meta">
                  {{ job.company }},
                  {{ formatDateRange(job.startDate, job.endDate, job.isCurrent) }}
                </p>
                <p class="resume__text">{{ job.description }}</p>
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
                <h3 class="resume__title">
                  <RouterLink :to="{ name: 'ProjectDetail', params: { id: project.id } }">
                    {{ project.title }}
                  </RouterLink>
                </h3>
                <p>{{ project.description }}</p>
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
                <h3 class="resume__title">
                  <a
                    v-if="cert.credentialUrl"
                    :href="cert.credentialUrl"
                    target="_blank"
                    rel="noopener noreferrer"
                    >{{ cert.name }}</a
                  >
                  <template v-else>{{ cert.name }}</template>
                </h3>
                <p class="resume__meta">{{ cert.issuer }}, {{ formatDate(cert.issueDate) }}</p>
              </div>
            </LoadState>
          </section>
        </div>
      </div>
    </AppPanel>
  </div>
</template>

<script setup lang="ts">
import { computed, reactive } from 'vue'
import { RouterLink } from 'vue-router'
import AppButton from '../components/shared/AppButton.vue'
import AppPanel from '../components/shared/AppPanel.vue'
import LoadState from '../components/shared/LoadState.vue'
import { usePortfolioContent } from '../composables/usePortfolioContent'
import { useSeoMeta } from '../composables/useSeoMeta'
import { formatDate, formatDateRange, yearsOfExperience } from '../utils/date'

useSeoMeta({ title: 'Resume', path: '/resume' })

const resume = reactive(
  usePortfolioContent('profile', 'experience', 'projects', 'skills', 'certifications')
)

const profile = computed(() => resume.profile.data)
const profileLinks = computed(() =>
  [
    { label: 'LinkedIn', href: profile.value?.linkedin },
    { label: 'GitHub', href: profile.value?.github },
  ].filter((link) => link.href)
)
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

// A printed page needs the form's full address
const contactFormUrl = `${window.location.origin}/contact`

// A PDF is saved only with every section in it, never mid-load or with a failed one
const complete = computed(() => Object.values(resume).every((part) => !part.loading && !part.error))

const print = () => window.print()
</script>

<style scoped>
.resume-page {
  padding: var(--space-6) var(--space-5);
}

.resume-page__bar {
  display: flex;
  justify-content: flex-end;
  margin-bottom: var(--space-4);
}

.resume__name {
  margin: 0;
}

.resume__contact {
  display: flex;
  flex-wrap: wrap;
  gap: var(--space-2) var(--space-5);
  margin: var(--space-3) 0 0;
  padding: 0;
  list-style: none;
  font-weight: 700;
}

.resume__fields {
  display: flex;
  flex-wrap: wrap;
  gap: var(--space-3);
  margin: var(--space-5) 0 0;
}

.resume__fields div {
  flex: 1 1 auto;
  padding: var(--space-2) var(--space-3);
  border: var(--border);
  border-color: var(--line);
  border-radius: var(--radius);
}

.resume__fields dd {
  margin: 0;
  font-weight: 700;
}

.resume__bio {
  max-width: 68ch;
  margin: var(--space-5) 0 0;
}

.resume__heading {
  margin: var(--space-6) 0 var(--space-1);
  padding-bottom: var(--space-2);
  border-bottom: var(--border);
  border-color: var(--accent);
  font-size: var(--text-lg);
  color: var(--accent);
}

.resume__entry {
  margin-top: var(--space-4);
}

.resume__entry p {
  margin: var(--space-1) 0 0;
}

.resume__title {
  margin: 0;
  font-size: var(--text-md);
}

.resume__fields dt,
.resume__meta {
  color: var(--dim);
  font-size: var(--text-sm);
}

.resume__text {
  white-space: pre-line;
}

.resume__skills {
  margin: 0;
}

.resume__skills div {
  margin-top: var(--space-3);
}

.resume__skills dt {
  font-weight: 700;
}

.resume__skills dd {
  margin: var(--space-1) 0 0;
}
</style>
