<template>
  <!-- eslint-disable vue/no-v-html -- Content sanitized via DOMPurify -->
  <!-- nosemgrep: javascript.vue.security.audit.xss.templates.avoid-v-html.avoid-v-html -->
  <div ref="root" class="markdown-content" v-html="html"></div>
  <!-- eslint-enable vue/no-v-html -->
</template>

<script setup lang="ts">
import { computed, onMounted, useTemplateRef, watch } from 'vue'
import { useTheme } from '../../composables/useTheme'
import { drawDiagrams, renderMarkdown } from '../../utils/markdown'

const props = defineProps<{ source: string }>()

const root = useTemplateRef<HTMLElement>('root')
const html = computed(() => renderMarkdown(props.source))
const { theme } = useTheme()

const draw = () => {
  if (root.value) void drawDiagrams(root.value)
}

onMounted(draw)
// Again once new HTML is in the page, and in each theme
watch([html, theme], draw, { flush: 'post' })
</script>

<style scoped>
.markdown-content :deep(:is(h1, h2, h3, h4)) {
  margin: var(--space-5) 0 var(--space-2);
}

/* The page has its own h1; markdown's heads a section */
.markdown-content :deep(h1) {
  font-size: var(--text-lg);
}

/* app.css zeroes block margins; markdown's blocks keep a line's room between them */
.markdown-content :deep(:is(p, ul, ol, pre, blockquote)) {
  margin: var(--space-4) 0;
}

/* A nested list sits tight, as the browser draws it */
.markdown-content :deep(:is(ul, ol) :is(ul, ol)) {
  margin: 0;
}

.markdown-content :deep(code) {
  padding: 0 var(--space-1);
  border-radius: var(--radius);
  background: var(--line);
  font-size: var(--text-sm);
}

.markdown-content :deep(pre) {
  overflow-x: auto;
  padding: var(--space-3) var(--space-4);
  border: var(--border-line);
  border-radius: var(--radius);
}

.markdown-content :deep(pre code) {
  padding: 0;
  background: none;
}

.markdown-content :deep(blockquote) {
  padding-left: var(--space-4);
  border-left: var(--border-line);
  color: var(--dim);
}

.markdown-content :deep(img) {
  max-width: 100%;
  height: auto;
}

.markdown-content :deep(.mermaid) {
  margin: var(--space-5) 0;
  padding: 0;
  border: 0;
}

/* Auto margins centre it and, unlike flex centring, keep a wider one's left edge scrollable */
.markdown-content :deep(.mermaid svg) {
  display: block;
  margin-inline: auto;
}

/* The content's, a quote's and a list item's own first and last blocks sit flush; last, so they beat the block margins above */
.markdown-content > :deep(:first-child),
.markdown-content :deep(:is(blockquote, li) > :first-child) {
  margin-top: 0;
}

.markdown-content > :deep(:last-child),
.markdown-content :deep(:is(blockquote, li) > :last-child) {
  margin-bottom: 0;
}
</style>
