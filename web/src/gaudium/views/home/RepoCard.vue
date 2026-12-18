<template>
  <router-link :to="{ name: 'repo', params: { repoId: repo.id } }" class="g-repo-card">
    <span class="g-repo-card__head">
      <span class="g-repo-card__names">
        <span class="g-repo-card__name">{{ repo.name }}</span>
        <span class="g-repo-card__owner">{{ repo.owner }}</span>
      </span>
      <span v-if="visibilityTitle" class="g-repo-card__visibility" :title="visibilityTitle">
        <Icon :name="visibilityIcon" class="g-repo-card__visibility-icon" />
        <span class="sr-only">{{ visibilityTitle }}</span>
      </span>
    </span>

    <span v-if="last" class="g-repo-card__last" :title="message || undefined">
      <PipelineStatusIcon :status="last.status" class="g-repo-card__status" />
      <span class="g-repo-card__pipeline">{{ `#${last.number} · ${eventText(last.event)}` }}</span>
    </span>
    <span v-else class="g-repo-card__last g-repo-card__none">{{ $t('repo.pipeline.no_pipelines') }}</span>

    <span class="g-repo-card__foot">
      <GStatusStrip v-if="strip" :items="strip" :length="10" :label="$t('gaudium.home.last_10')" />
      <span v-if="last" class="g-repo-card__since">{{ since }}</span>
    </span>
  </router-link>
</template>

<script lang="ts" setup>
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';

import Icon from '~/components/atomic/Icon.vue';
import PipelineStatusIcon from '~/components/repo/pipeline/PipelineStatusIcon.vue';
import usePipeline from '~/compositions/usePipeline';
import { RepoVisibility } from '~/lib/api/types';
import type { Pipeline, Repo } from '~/lib/api/types';

import { useStatusText } from '../../composables/useStatusText';
import type { RepoRecent } from '../../lib/gaudium-api';
import GStatusStrip from '../../ui/GStatusStrip.vue';
import type { StripItem } from '../../ui/tone';
import { useEventText } from '../../ui/useEventText';

// A recently visited repository (the upstream RepoItem): name, owner, visibility, the last
// pipeline and the strip of the last 10. Without `recent` (aggregate endpoint failed) the strip
// is left out.
const props = defineProps<{
  repo: Repo;
  recent?: RepoRecent;
}>();

const { t } = useI18n();
const eventText = useEventText();
const statusText = useStatusText();

// The repository list carries the last pipeline; the aggregate answer covers a list without it.
const last = computed<Pipeline | undefined>(
  () => props.repo.last_pipeline ?? (props.recent?.pipelines[0] as Pipeline | undefined),
);
const { since, message } = usePipeline(last);

const strip = computed<StripItem[] | undefined>(() =>
  props.recent?.pipelines
    .map((pipeline) => ({ status: pipeline.status, title: `#${pipeline.number} · ${statusText(pipeline.status)}` }))
    .reverse(),
);

const visibilityIcon = computed(() =>
  props.repo.visibility === RepoVisibility.Private ? 'visibility-private' : 'visibility-internal',
);
const visibilityTitle = computed(() => {
  if (props.repo.visibility === RepoVisibility.Private) {
    return `${t('repo.visibility.visibility')}: ${t('repo.visibility.private.private')}`;
  }
  if (props.repo.visibility === RepoVisibility.Internal) {
    return `${t('repo.visibility.visibility')}: ${t('repo.visibility.internal.internal')}`;
  }
  return undefined;
});
</script>

<style scoped>
.g-repo-card {
  display: flex;
  flex-direction: column;
  gap: 10px;
  min-width: 0;
  padding: 14px 16px;
  border: 1px solid var(--g-border);
  border-radius: var(--g-radius-lg);
  background: var(--g-surface);
  color: var(--g-text);
  box-shadow: var(--g-shadow-sm);
}

.g-repo-card:hover {
  border-color: var(--g-border-2);
  background: var(--g-hover);
}

.g-repo-card:focus-visible {
  outline: 2px solid var(--g-focus);
  outline-offset: 2px;
}

.g-repo-card__head {
  display: flex;
  align-items: flex-start;
  gap: 8px;
}

.g-repo-card__names {
  display: flex;
  flex: 1;
  flex-direction: column;
  min-width: 0;
}

.g-repo-card__name {
  overflow: hidden;
  font-weight: 600;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.g-repo-card__owner {
  overflow: hidden;
  color: var(--g-text-3);
  font-size: 12px;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.g-repo-card__visibility {
  color: var(--g-text-3);
}

.g-repo-card__visibility-icon {
  width: 16px;
  height: 16px;
}

.g-repo-card__last {
  display: flex;
  align-items: center;
  gap: 6px;
  min-width: 0;
  color: var(--g-text-2);
  font-size: 13px;
}

.g-repo-card__status {
  flex-shrink: 0;
  width: 16px;
  height: 16px;
}

.g-repo-card__status :deep(svg) {
  width: 16px;
  height: 16px;
}

.g-repo-card__pipeline {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.g-repo-card__foot {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  min-height: 16px;
}

.g-repo-card__since {
  margin-left: auto;
  color: var(--g-text-3);
  font-size: 12px;
  white-space: nowrap;
}
</style>
