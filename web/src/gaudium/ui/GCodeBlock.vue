<template>
  <section class="g-code" :aria-label="title ?? label">
    <div class="g-code__head">
      <span v-if="title" class="g-code__title">{{ title }}</span>
      <span class="g-code__spacer" />
      <slot name="actions" />
      <GButton
        size="sm"
        :text="copied ? $t('gaudium.ui.copied') : $t('gaudium.ui.copy')"
        data-code="copy"
        @click="copy"
      />
      <span class="g-code__live" role="status">{{ copied ? $t('gaudium.ui.copied') : '' }}</span>
    </div>
    <div class="g-code__body">
      <div
        v-for="(line, index) in lines"
        :id="numbered ? lineId(index + 1) : undefined"
        :key="index"
        class="g-code__line"
        :class="{ 'g-code__line--marked': marked === index + 1, 'g-code__line--plain': !numbered }"
        :aria-current="marked === index + 1 ? 'location' : undefined"
      >
        <router-link
          v-if="numbered"
          :to="{ hash: `#${lineId(index + 1)}` }"
          replace
          class="g-code__number"
          :aria-label="$t('gaudium.ui.code_line', { line: index + 1 })"
        >
          {{ index + 1 }}
        </router-link>
        <code class="g-code__text">
          <span
            v-for="(token, t) in line"
            :key="t"
            :class="token.kind && `g-code__${token.kind}`"
            v-text="token.text"
          />
        </code>
      </div>
    </div>
  </section>
</template>

<script lang="ts" setup>
import { computed, nextTick, onBeforeUnmount, ref, watch } from 'vue';
import { useRoute } from 'vue-router';

import { highlightYamlLine } from '../lib/yaml-highlight';
import type { YamlToken } from '../lib/yaml-highlight';
import GButton from './GButton.vue';

// A block of code with line numbers: each number is a link to its own line (`#L12`, or
// `#<anchorPrefix>L12` when the page has several blocks); opening such a link scrolls to the line
// and marks it. "Copy" puts the whole text on the clipboard. YAML gets a simple highlight.
const {
  code,
  title = undefined,
  label = undefined,
  language = 'yaml',
  anchorPrefix = '',
  numbered = true,
} = defineProps<{
  code: string;
  title?: string;
  // Accessible name when there is no title.
  label?: string;
  language?: 'yaml' | 'text';
  anchorPrefix?: string;
  // Off for a short snippet, such as a command: no line numbers nor anchors.
  numbered?: boolean;
}>();

const route = useRoute();

const lines = computed<YamlToken[][]>(() => {
  const raw = code.endsWith('\n') ? code.slice(0, -1) : code;
  return raw.split('\n').map((line) => (language === 'yaml' ? highlightYamlLine(line) : [{ text: line }]));
});

function lineId(line: number): string {
  return `${anchorPrefix}L${line}`;
}

const marked = computed(() => {
  const match = /^#(.*)L(\d+)$/.exec(decodeURIComponent(route.hash));
  if (!numbered || !match || match[1] !== anchorPrefix) return undefined;
  const line = Number(match[2]);
  return line >= 1 && line <= lines.value.length ? line : undefined;
});

watch(
  marked,
  async (line) => {
    if (line === undefined) return;
    await nextTick();
    document.getElementById(lineId(line))?.scrollIntoView({ block: 'center' });
  },
  { immediate: true },
);

const copied = ref(false);
let timer: ReturnType<typeof setTimeout> | undefined;

async function copy() {
  await navigator.clipboard.writeText(code);
  copied.value = true;
  clearTimeout(timer);
  timer = setTimeout(() => (copied.value = false), 2000);
}

onBeforeUnmount(() => clearTimeout(timer));
</script>

<style scoped>
.g-code {
  overflow: hidden;
  border: 1px solid var(--g-border);
  border-radius: var(--g-radius-lg);
  background: var(--g-surface);
}

.g-code__head {
  display: flex;
  align-items: center;
  gap: 8px;
  min-height: 48px;
  padding: 8px 12px 8px 16px;
  border-bottom: 1px solid var(--g-border);
}

.g-code__title {
  overflow: hidden;
  color: var(--g-text);
  font-family: var(--font-mono), monospace;
  font-size: 13px;
  font-weight: 500;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.g-code__spacer {
  flex: 1;
}

.g-code__live {
  position: absolute;
  width: 1px;
  height: 1px;
  overflow: hidden;
  clip-path: inset(50%);
}

.g-code__body {
  padding: 8px 0;
  overflow-x: auto;
  font:
    13px/20px var(--font-mono),
    monospace;
}

.g-code__line {
  display: grid;
  grid-template-columns: 52px max-content;
  min-width: 100%;
  width: max-content;
}

.g-code__line--plain {
  grid-template-columns: max-content;
  padding-left: 16px;
}

.g-code__line--marked {
  background: var(--g-surface-2);
  box-shadow: inset 3px 0 0 var(--g-accent);
}

.g-code__number {
  padding-right: 16px;
  color: var(--g-text-3);
  text-align: right;
  text-decoration: none;
  user-select: none;
}

.g-code__number:hover {
  color: var(--g-text);
}

.g-code__number:focus-visible {
  outline: 2px solid var(--g-focus);
  outline-offset: -2px;
}

.g-code__text {
  padding: 0 16px 0 0;
  border-radius: 0;
  background: none;
  color: var(--g-text);
  font: inherit;
  white-space: pre;
}

.g-code__key {
  color: var(--g-accent-text);
}

.g-code__comment {
  color: var(--g-text-3);
}

.g-code__secret {
  color: var(--g-warn-text);
}
</style>
