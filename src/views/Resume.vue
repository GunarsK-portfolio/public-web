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
                <ExperienceList :jobs="resume.experience.data ?? []" />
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
                  class="entry keep-together"
                >
                  <h3>
                    <RouterLink :to="{ name: 'ProjectDetail', params: { slug: project.slug } }">
                      {{ project.title }}
                    </RouterLink>
                  </h3>
                  <p class="prose">{{ project.description }}</p>
                  <p v-if="project.technologies?.length" class="small-text">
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
                <SkillList :skills="resume.skills.data ?? []" />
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
                <CertificationList :certifications="resume.certifications.data ?? []" />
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
import CertificationList from '../components/portfolio/CertificationList.vue'
import ExperienceList from '../components/portfolio/ExperienceList.vue'
import SkillList from '../components/portfolio/SkillList.vue'
import AppButton from '../components/shared/AppButton.vue'
import AppFields from '../components/shared/AppFields.vue'
import AppPanel from '../components/shared/AppPanel.vue'
import LoadState from '../components/shared/LoadState.vue'
import ProfileLinks from '../components/shared/ProfileLinks.vue'
import { usePortfolioContent } from '../composables/usePortfolioContent'
import { useSeoMeta } from '../composables/useSeoMeta'
import { yearsOfExperience } from '../utils/date'
import { SITE } from '../site'

useSeoMeta()

const resume = reactive(usePortfolioContent())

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
</style>
