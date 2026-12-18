<template>
  <button
    type="button"
    class="g-gsearch"
    :aria-label="$t('gaudium.layout.search.open')"
    aria-haspopup="dialog"
    :aria-keyshortcuts="isMac ? 'Meta+K' : 'Control+K'"
    @click="openSearch"
  >
    <svg class="g-gsearch__icon" viewBox="0 0 24 24" aria-hidden="true">
      <circle cx="11" cy="11" r="7" />
      <path d="m20 20-3.5-3.5" />
    </svg>
    <span class="g-gsearch__text">{{ $t('gaudium.layout.search.placeholder') }}</span>
    <kbd class="g-gsearch__kbd">{{ shortcut }}</kbd>
  </button>

  <GDialog v-model:open="open" :title="$t('gaudium.layout.search.title')" size="md">
    <input
      v-model="query"
      type="search"
      class="g-gsearch__input"
      role="combobox"
      aria-autocomplete="list"
      :aria-expanded="results.length > 0"
      :aria-controls="listId"
      :aria-activedescendant="results.length > 0 ? optionId(active) : undefined"
      :aria-label="$t('gaudium.layout.search.placeholder')"
      :placeholder="$t('gaudium.layout.search.placeholder')"
      @keydown.down.prevent="move(1)"
      @keydown.up.prevent="move(-1)"
      @keydown.enter.prevent="go(results[active])"
    />
    <ul :id="listId" class="g-gsearch__list" role="listbox" :aria-label="$t('gaudium.layout.search.title')">
      <template v-for="group in groups" :key="group.label">
        <li class="g-gsearch__group" role="presentation">{{ group.label }}</li>
        <li
          v-for="result in group.items"
          :id="optionId(results.indexOf(result))"
          :key="result.key"
          role="option"
          class="g-gsearch__option"
          :class="{ 'g-gsearch__option--on': results.indexOf(result) === active }"
          :aria-selected="results.indexOf(result) === active"
          @mousemove="active = results.indexOf(result)"
          @click="go(result)"
        >
          <PipelineStatusIcon v-if="result.status" :status="result.status" class="g-gsearch__status" />
          <Icon v-else name="repo" class="g-gsearch__status" />
          <span class="g-gsearch__label">{{ result.label }}</span>
          <span v-if="result.detail" class="g-gsearch__detail">{{ result.detail }}</span>
        </li>
      </template>
    </ul>
    <p v-if="query.trim() !== '' && results.length === 0" class="g-gsearch__empty" role="status">
      {{ $t('gaudium.layout.search.empty', { query: query.trim() }) }}
    </p>
    <p class="g-gsearch__hint">{{ $t('gaudium.layout.search.hint') }}</p>
  </GDialog>
</template>

<script lang="ts" setup>
import { useEventListener } from '@vueuse/core';
import { computed, ref, useId, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import { useRoute, useRouter } from 'vue-router';
import type { RouteLocationRaw } from 'vue-router';

import Icon from '~/components/atomic/Icon.vue';
import PipelineStatusIcon from '~/components/repo/pipeline/PipelineStatusIcon.vue';
import useAuthentication from '~/compositions/useAuthentication';
import type { PipelineStatus } from '~/lib/api/types';
import { usePipelineStore } from '~/store/pipelines';
import { useRepoStore } from '~/store/repos';

import GDialog from '../ui/GDialog.vue';

interface Result {
  key: string;
  kind: 'repo' | 'pipeline';
  label: string;
  detail?: string;
  status?: PipelineStatus;
  to: RouteLocationRaw;
}

const LIMIT = 8;

const { t } = useI18n();
const route = useRoute();
const router = useRouter();
const repoStore = useRepoStore();
const pipelineStore = usePipelineStore();
const { isAuthenticated } = useAuthentication();

const open = ref(false);
const query = ref('');
const active = ref(0);
const listId = useId();
const optionId = (index: number) => `${listId}-${index}`;

const isMac = /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent);
const shortcut = isMac ? '⌘K' : 'Ctrl K';

const repoId = computed(() => (route.params.repoId === undefined ? undefined : Number(route.params.repoId)));
const currentRepo = computed(() => (repoId.value === undefined ? undefined : repoStore.repos.get(repoId.value)));
const repoPipelines = pipelineStore.getRepoPipelines(computed(() => repoId.value ?? -1));

const repoResults = computed<Result[]>(() => {
  const q = query.value.trim().toLowerCase();
  return repoStore.ownedRepos
    .filter((repo) => q === '' || repo.full_name.toLowerCase().includes(q))
    .slice(0, LIMIT)
    .map((repo) => ({
      key: `repo-${repo.id}`,
      kind: 'repo',
      label: repo.full_name,
      to: { name: 'repo', params: { repoId: repo.id } },
    }));
});

// Inside a repository: `#42` (or `42`) finds pipeline 42; other text is looked up in the branch
// and in the commit message.
const pipelineResults = computed<Result[]>(() => {
  if (repoId.value === undefined) return [];
  const q = query.value.trim().toLowerCase();
  const number = /^#?(\d+)$/.exec(q)?.[1];
  return repoPipelines.value
    .filter((pipeline) => {
      if (q === '') return true;
      if (number !== undefined) return String(pipeline.number) === number;
      return pipeline.branch.toLowerCase().includes(q) || pipeline.message.toLowerCase().includes(q);
    })
    .slice(0, LIMIT)
    .map((pipeline) => ({
      key: `pipeline-${pipeline.number}`,
      kind: 'pipeline',
      label: `#${pipeline.number} ${pipeline.message.split('\n')[0]}`,
      detail: pipeline.branch,
      status: pipeline.status,
      to: { name: 'repo-pipeline', params: { repoId: repoId.value, pipelineId: pipeline.number } },
    }));
});

const groups = computed(() =>
  [
    {
      label: t('gaudium.layout.search.pipelines', { repo: currentRepo.value?.full_name ?? String(repoId.value) }),
      items: pipelineResults.value,
    },
    { label: t('gaudium.layout.search.repos'), items: repoResults.value },
  ].filter((group) => group.items.length > 0),
);
const results = computed(() => groups.value.flatMap((group) => group.items));

watch(query, () => {
  active.value = 0;
});

function move(step: number) {
  const count = results.value.length;
  if (count === 0) return;
  active.value = (active.value + step + count) % count;
}

async function go(result: Result | undefined) {
  if (!result) return;
  open.value = false;
  await router.push(result.to);
}

async function openSearch() {
  query.value = '';
  active.value = 0;
  open.value = true;
  // The feed loads the repositories when the top bar mounts; this covers a search before that.
  if (isAuthenticated && repoStore.ownedRepos.length === 0) await repoStore.loadRepos();
  if (repoId.value !== undefined && repoPipelines.value.length === 0) {
    await pipelineStore.loadRepoPipelines(repoId.value);
  }
}

// ⌘K on macOS, Ctrl+K elsewhere; both work everywhere, so an external keyboard does not matter.
useEventListener(window, 'keydown', (event: KeyboardEvent) => {
  if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
    event.preventDefault();
    if (!open.value) void openSearch();
  }
});
</script>

<style scoped>
.g-gsearch {
  display: flex;
  align-items: center;
  gap: 8px;
  width: 300px;
  height: 36px;
  padding: 0 10px;
  border: 1px solid var(--g-border);
  border-radius: 9px;
  background: var(--g-bg);
  color: var(--g-text-3);
  font: inherit;
  font-size: 13px;
  cursor: pointer;
}

.g-gsearch:hover {
  background: var(--g-hover);
}

.g-gsearch:focus-visible {
  outline: 2px solid var(--g-focus);
  outline-offset: 2px;
}

.g-gsearch__icon {
  flex: 0 0 auto;
  width: 14px;
  height: 14px;
  fill: none;
  stroke: currentcolor;
  stroke-width: 2;
}

.g-gsearch__text {
  flex: 1;
  overflow: hidden;
  text-align: left;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.g-gsearch__kbd {
  padding: 0 5px;
  border: 1px solid var(--g-border);
  border-radius: 4px;
  font:
    11px 'Geist Mono',
    monospace;
}

.g-gsearch__input {
  width: 100%;
  height: 40px;
  padding: 0 12px;
  border: 1px solid var(--g-border);
  border-radius: 9px;
  background: var(--g-bg);
  color: var(--g-text);
  font: inherit;
}

.g-gsearch__input:focus-visible {
  outline: 2px solid var(--g-focus);
  outline-offset: 1px;
}

.g-gsearch__list {
  max-height: min(50vh, 420px);
  margin: 10px 0 0;
  padding: 0;
  overflow-y: auto;
  list-style: none;
}

.g-gsearch__group {
  padding: 10px 8px 4px;
  color: var(--g-text-3);
  font-size: 12px;
  font-weight: 500;
}

.g-gsearch__option {
  display: flex;
  align-items: center;
  gap: 10px;
  min-width: 0;
  padding: 8px;
  border-radius: 8px;
  color: var(--g-text);
  cursor: pointer;
}

.g-gsearch__option--on {
  background: var(--g-hover);
}

.g-gsearch__status {
  flex: 0 0 auto;
  width: 16px;
  height: 16px;
}

.g-gsearch__label {
  flex: 1;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.g-gsearch__detail {
  flex: 0 1 auto;
  min-width: 0;
  overflow: hidden;
  color: var(--g-text-3);
  font:
    12px 'Geist Mono',
    monospace;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.g-gsearch__empty,
.g-gsearch__hint {
  margin: 10px 8px 0;
  color: var(--g-text-3);
  font-size: 12px;
}

@media (max-width: 1100px) {
  .g-gsearch {
    width: 36px;
    justify-content: center;
    padding: 0;
    background: var(--g-surface);
  }

  .g-gsearch__text,
  .g-gsearch__kbd {
    display: none;
  }
}
</style>
