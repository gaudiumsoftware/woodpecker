<template>
  <li class="g-feed-item">
    <PipelineStatusIcon :status="pipeline.status" class="g-feed-item__status" />
    <div class="g-feed-item__body">
      <router-link :to="{ name: 'repo', params: { repoId: pipeline.repo_id } }" class="g-feed-item__repo">
        {{ repoName }}
      </router-link>
      <router-link
        :to="{ name: 'repo-pipeline', params: { repoId: pipeline.repo_id, pipelineId: pipeline.number } }"
        class="g-feed-item__title"
        :title="message"
      >
        <RenderMarkdown :content="shortMessage" inline />
      </router-link>
      <span class="g-feed-item__meta">
        <span>{{ `#${pipeline.number}` }}</span>
        <span>{{ eventText(pipeline.event) }}</span>
        <span :title="created">{{ since }}</span>
        <span>{{ duration }}</span>
      </span>
    </div>
  </li>
</template>

<script lang="ts" setup>
import { computed, toRef } from 'vue';

import RenderMarkdown from '~/components/atomic/RenderMarkdown.vue';
import PipelineStatusIcon from '~/components/repo/pipeline/PipelineStatusIcon.vue';
import usePipeline from '~/compositions/usePipeline';
import type { PipelineFeed } from '~/lib/api/types';
import { useRepoStore } from '~/store/repos';

import { useEventText } from '../ui/useEventText';

const props = defineProps<{
  pipeline: PipelineFeed;
}>();

const pipeline = toRef(props, 'pipeline');
const repo = useRepoStore().getRepo(computed(() => pipeline.value.repo_id));
const repoName = computed(() =>
  repo.value ? `${repo.value.owner} / ${repo.value.name}` : `#${pipeline.value.repo_id}`,
);
const eventText = useEventText();

// First line of the commit message as inline Markdown with emoji, like the upstream feed.
const { since, duration, created, message, shortMessage } = usePipeline(pipeline);
</script>

<style scoped>
.g-feed-item {
  position: relative;
  display: grid;
  grid-template-columns: 18px minmax(0, 1fr);
  gap: 10px;
  padding: 12px 18px;
  border-bottom: 1px solid var(--g-border);
}

.g-feed-item:hover {
  background: var(--g-hover);
}

.g-feed-item__status {
  width: 18px;
  height: 18px;
}

.g-feed-item__body {
  display: flex;
  flex-direction: column;
  min-width: 0;
}

.g-feed-item__repo {
  position: relative;
  z-index: 1;
  align-self: flex-start;
  max-width: 100%;
  overflow: hidden;
  color: var(--g-text-3);
  font-size: 12px;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.g-feed-item__repo:hover {
  color: var(--g-text);
  text-decoration: underline;
}

.g-feed-item__title {
  overflow: hidden;
  color: var(--g-text);
  font-weight: 500;
  text-decoration: none;
  text-overflow: ellipsis;
  white-space: nowrap;
}

/* The whole row opens the pipeline; the repository link stays on top of it. */
.g-feed-item__title::after {
  content: '';
  position: absolute;
  inset: 0;
}

.g-feed-item__title:focus-visible {
  outline: none;
}

.g-feed-item__title:focus-visible::after {
  outline: 2px solid var(--g-focus);
  outline-offset: -2px;
}

.g-feed-item__repo:focus-visible {
  outline: 2px solid var(--g-focus);
  outline-offset: 2px;
}

.g-feed-item__meta {
  display: flex;
  flex-wrap: wrap;
  gap: 0 6px;
  color: var(--g-text-3);
  font-size: 12px;
}

.g-feed-item__meta > span + span::before {
  content: '·';
  margin-right: 6px;
}
</style>
