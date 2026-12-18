<template>
  <router-link
    :to="{ name: 'repo-pipeline', params: { pipelineId: pipeline.number } }"
    class="g-prow"
    :class="`g-prow--${tone}`"
  >
    <span class="g-prow__status" :title="statusText(pipeline.status)">
      <PipelineStatusIcon :status="pipeline.status" />
    </span>
    <span class="g-prow__number" data-field="number">{{ `#${pipeline.number}` }}</span>
    <span class="g-prow__main">
      <RenderMarkdown class="g-prow__message" data-field="message" :title="message" :content="shortMessage" inline />
      <span class="g-prow__meta">
        <span class="g-prow__author" data-field="author">
          <Icon v-if="pipeline.event === 'cron'" name="stopwatch" class="g-prow__icon" />
          <img v-else-if="pipeline.author_avatar" class="g-prow__avatar" :src="pipeline.author_avatar" alt="" />
          {{ pipeline.author }}
        </span>
        <span class="g-prow__chip" data-field="ref" :title="eventText(pipeline.event)">
          <Icon :name="eventIcon" class="g-prow__icon" />{{ prettyRef }}
        </span>
        <span data-field="event">{{ eventText(pipeline.event) }}</span>
        <span class="g-prow__mono" data-field="commit">
          <Icon name="commit" class="g-prow__icon" />{{ pipeline.commit.slice(0, 10) }}
        </span>
      </span>
    </span>
    <span class="g-prow__strip">
      <GStatusStrip
        v-if="workflows.length > 0"
        :items="workflows"
        shape="square"
        :label="$t('gaudium.repo.list.workflows')"
      />
    </span>
    <span class="g-prow__duration" data-field="duration" :title="durationTitle">{{ durationText }}</span>
    <span class="g-prow__since" data-field="since" :title="$t('repo.pipeline.created', { created })">{{ since }}</span>
  </router-link>
</template>

<script lang="ts" setup>
import { computed, toRef } from 'vue';
import { useI18n } from 'vue-i18n';

import Icon from '~/components/atomic/Icon.vue';
import type { IconNames } from '~/components/atomic/Icon.vue';
import RenderMarkdown from '~/components/atomic/RenderMarkdown.vue';
import PipelineStatusIcon from '~/components/repo/pipeline/PipelineStatusIcon.vue';
import { useDate } from '~/compositions/useDate';
import usePipeline from '~/compositions/usePipeline';
import type { Pipeline } from '~/lib/api/types';

import { useStatusText } from '../../composables/useStatusText';
import { formatDuration } from '../../lib/duration';
import type { WorkflowState } from '../../lib/gaudium-api';
import GStatusStrip from '../../ui/GStatusStrip.vue';
import { statusTone } from '../../ui/tone';
import type { StripItem } from '../../ui/tone';
import { useEventText } from '../../ui/useEventText';

// One pipeline of a list (the upstream PipelineItem): status, number, commit message, author,
// event and ref, commit, the statuses of its workflows, duration (ticking while it runs) and age.
const props = defineProps<{
  pipeline: Pipeline;
  // Fetched for the list; the workflows of the store, kept live, win when present.
  workflowStates?: WorkflowState[];
}>();

const { t } = useI18n();
const { durationAsNumber } = useDate();
const eventText = useEventText();
const statusText = useStatusText();
const pipeline = toRef(props, 'pipeline');
const { since, durationElapsed, message, shortMessage, prettyRef, created } = usePipeline(pipeline);

const tone = computed(() => statusTone(props.pipeline.status));

const EVENT_ICONS: Partial<Record<Pipeline['event'], IconNames>> = {
  pull_request: 'pull-request',
  pull_request_closed: 'pull-request-closed',
  pull_request_metadata: 'pull-request-metadata',
  deployment: 'deployment',
  tag: 'tag',
  release: 'tag',
  manual: 'manual-pipeline',
};
const eventIcon = computed<IconNames>(() => EVENT_ICONS[props.pipeline.event] ?? 'branch');

const elapsed = computed(() => durationElapsed.value ?? 0);
const durationText = computed(() => (elapsed.value > 0 ? formatDuration(elapsed.value / 1000) : t('time.not_started')));
const durationTitle = computed(() =>
  elapsed.value > 0 ? t('repo.pipeline.duration', { duration: durationAsNumber(elapsed.value) }) : undefined,
);

// The list API leaves the workflows out: the store has them for live updates and pipelines
// opened in this session; the list fetches the others, already ordered by pid.
const workflows = computed<StripItem[]>(() => {
  const live = props.pipeline.workflows;
  const ordered = live?.length ? [...live].sort((a, b) => a.pid - b.pid) : (props.workflowStates ?? []);
  return ordered.map((workflow) => ({
    status: workflow.state,
    title: `${workflow.name}: ${statusText(workflow.state)}`,
  }));
});
</script>

<style scoped>
.g-prow {
  display: grid;
  grid-template-columns: 20px 56px minmax(0, 1fr) 180px 112px 96px;
  align-items: center;
  gap: 16px;
  min-height: 64px;
  padding: 10px 18px;
  border-bottom: 1px solid var(--g-border);
  color: var(--g-text);
  text-decoration: none;
  box-shadow: inset 3px 0 0 var(--g-prow-tone, transparent);
}

.g-prow:hover {
  background: var(--g-hover);
  text-decoration: none;
}

.g-prow:focus-visible {
  outline: 2px solid var(--g-focus);
  outline-offset: -2px;
}

.g-prow--ok {
  --g-prow-tone: var(--g-ok);
}

.g-prow--bad {
  --g-prow-tone: var(--g-bad);
}

.g-prow--run {
  --g-prow-tone: var(--g-run);
}

.g-prow--warn {
  --g-prow-tone: var(--g-warn);
}

.g-prow--idle {
  --g-prow-tone: var(--g-idle);
}

.g-prow__status {
  display: inline-flex;
  width: 20px;
  height: 20px;
}

.g-prow__status :deep(svg) {
  width: 20px;
  height: 20px;
}

.g-prow__number,
.g-prow__mono,
.g-prow__duration {
  font-family: var(--font-mono), monospace;
}

.g-prow__number {
  color: var(--g-text-2);
}

.g-prow__main {
  display: flex;
  flex-direction: column;
  gap: 4px;
  min-width: 0;
}

.g-prow__message {
  overflow: hidden;
  font-weight: 500;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.g-prow__meta {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 4px 14px;
  min-width: 0;
  color: var(--g-text-2);
  font-size: 13px;
}

.g-prow__author {
  display: inline-flex;
  align-items: center;
  gap: 6px;
}

.g-prow__avatar {
  width: 18px;
  height: 18px;
  border-radius: 50%;
}

.g-prow__icon {
  flex-shrink: 0;
  width: 14px;
  height: 14px;
}

.g-prow__chip {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  max-width: 100%;
  padding: 1px 7px;
  overflow: hidden;
  border-radius: 6px;
  background: var(--g-surface-2);
  color: var(--g-text);
  font:
    12px/20px var(--font-mono),
    monospace;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.g-prow__mono {
  display: inline-flex;
  align-items: center;
  gap: 4px;
}

.g-prow__strip {
  min-width: 0;
}

.g-prow__duration,
.g-prow__since {
  font-size: 13px;
  text-align: right;
}

.g-prow__since {
  color: var(--g-text-2);
}

@media (max-width: 900px) {
  .g-prow {
    grid-template-columns: auto minmax(0, 1fr) auto auto;
    grid-template-areas:
      'status main main main'
      'number strip duration since';
    gap: 8px 12px;
    padding: 12px 16px;
  }

  .g-prow__status {
    grid-area: status;
  }

  .g-prow__number {
    grid-area: number;
    font-size: 12px;
  }

  .g-prow__main {
    grid-area: main;
  }

  .g-prow__strip {
    grid-area: strip;
  }

  .g-prow__duration {
    grid-area: duration;
  }

  .g-prow__since {
    grid-area: since;
  }
}
</style>
