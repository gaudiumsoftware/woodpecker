<template>
  <nav ref="nav" class="g-tabs" :aria-label="label" @keydown="onKeydown">
    <RouterLink
      v-for="(tab, index) in tabs"
      :key="index"
      v-slot="{ href, navigate, isActive, isExactActive }"
      :to="tab.to"
      custom
    >
      <a
        :href="href"
        class="g-tabs__tab"
        :class="{ 'g-tabs__tab--on': tab.exact ? isExactActive : isActive }"
        :aria-current="(tab.exact ? isExactActive : isActive) ? 'page' : undefined"
        @click="navigate"
      >
        {{ tab.label }}
        <em v-if="tab.count !== undefined" :class="countClass(tab)">{{ tab.count }}</em>
      </a>
    </RouterLink>
  </nav>
</template>

<script lang="ts" setup>
import { useTemplateRef } from 'vue';
import { RouterLink, useRouter } from 'vue-router';

import type { TabItem } from './types';

const { tabs } = defineProps<{
  tabs: TabItem[];
  label: string;
}>();

const router = useRouter();

const countClass = (tab: TabItem) => ['g-tabs__count', { 'g-tabs__count--bad': tab.countTone === 'bad' }];
const nav = useTemplateRef<HTMLElement>('nav');

// Left/Right move to the previous/next tab (wrapping), Home/End to the first/last, and open it.
async function onKeydown(event: KeyboardEvent) {
  const links = [...(nav.value?.querySelectorAll<HTMLAnchorElement>('a.g-tabs__tab') ?? [])];
  const current = links.indexOf(event.target as HTMLAnchorElement);
  if (current === -1) return;
  const last = links.length - 1;
  const next = {
    ArrowRight: current === last ? 0 : current + 1,
    ArrowLeft: current === 0 ? last : current - 1,
    Home: 0,
    End: last,
  }[event.key];
  if (next === undefined) return;
  event.preventDefault();
  links[next].focus();
  await router.push(tabs[next].to);
}
</script>

<style scoped>
.g-tabs {
  display: flex;
  gap: 4px;
  overflow: auto hidden;
  border-bottom: 1px solid var(--g-border);
  scrollbar-width: none;
}

.g-tabs__tab {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  margin-bottom: -1px;
  padding: 10px 12px;
  border-bottom: 2px solid transparent;
  color: var(--g-text-2);
  font-weight: 500;
  white-space: nowrap;
  text-decoration: none;
}

.g-tabs__tab:hover {
  color: var(--g-text);
  text-decoration: none;
}

.g-tabs__tab:focus-visible {
  outline: 2px solid var(--g-focus);
  outline-offset: -2px;
  border-radius: 6px;
}

.g-tabs__tab--on {
  border-bottom-color: var(--g-text);
  color: var(--g-text);
}

.g-tabs__count {
  padding: 1px 6px;
  border-radius: 999px;
  background: var(--g-surface-2);
  color: var(--g-text-2);
  font:
    500 11px var(--font-mono),
    monospace;
  font-style: normal;
}

.g-tabs__count--bad {
  background: var(--g-bad-soft);
  color: var(--g-bad-text);
}
</style>
