<template>
  <div class="g-perrors">
    <GCard v-if="runtimeErrorWorkflows.length > 0" :title="$t('repo.pipeline.runtime_errors')" flush>
      <div
        v-for="workflow in runtimeErrorWorkflows"
        :key="workflow.id"
        class="g-perrors__row"
        data-error="runtime"
        data-kind="error"
      >
        <Icon name="alert" class="g-perrors__icon g-perrors__icon--bad" />
        <div class="g-perrors__main">
          <div class="g-perrors__meta">
            <GBadge tone="bad" :text="$t('gaudium.pipeline.errors.error')" />
            <code class="g-perrors__mono">{{ workflow.name }}</code>
          </div>
          <pre class="g-perrors__box">{{ workflow.error }}</pre>
        </div>
      </div>
    </GCard>

    <GCard v-if="parseErrors.length > 0" :title="$t('repo.pipeline.parse_errors')" flush>
      <div
        v-for="(item, index) in parseErrors"
        :key="index"
        class="g-perrors__row"
        data-error="parse"
        :data-kind="item.error.is_warning ? 'warning' : 'error'"
      >
        <Icon
          name="alert"
          class="g-perrors__icon"
          :class="item.error.is_warning ? 'g-perrors__icon--warn' : 'g-perrors__icon--bad'"
        />
        <div class="g-perrors__main">
          <div class="g-perrors__meta">
            <GBadge
              :tone="item.error.is_warning ? 'warn' : 'bad'"
              :text="
                item.error.is_warning ? $t('gaudium.pipeline.errors.warning') : $t('gaudium.pipeline.errors.error')
              "
            />
            <code class="g-perrors__mono" data-field="type">{{ item.error.type }}</code>
            <span v-if="item.file || item.field" class="g-perrors__location" data-field="location">
              <b v-if="item.file" class="g-perrors__mono">{{ item.file }}</b>
              <span v-if="item.field" class="g-perrors__mono" :class="{ 'g-perrors__field': item.file }">{{
                item.field
              }}</span>
            </span>
            <DocsLink v-if="item.docs !== undefined" :topic="item.field ?? ''" :url="item.docs" />
          </div>
          <RenderMarkdown class="g-perrors__message" :content="item.error.message" />
        </div>
        <GButton
          v-if="item.to"
          size="sm"
          icon="file-cog-outline"
          :to="item.to"
          :text="$t('gaudium.pipeline.errors.open_config')"
          class="g-perrors__open"
          data-field="open-config"
        />
      </div>
    </GCard>

    <GEmptyState
      v-if="runtimeErrorWorkflows.length === 0 && parseErrors.length === 0"
      icon="alert"
      :title="$t('gaudium.pipeline.errors.empty')"
    />
  </div>
</template>

<script lang="ts" setup>
import { decode } from 'js-base64';
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import type { RouteLocationRaw } from 'vue-router';

import DocsLink from '~/components/atomic/DocsLink.vue';
import Icon from '~/components/atomic/Icon.vue';
import RenderMarkdown from '~/components/atomic/RenderMarkdown.vue';
import { requiredInject } from '~/compositions/useInjectProvide';
import { useWPTitle } from '~/compositions/useWPTitle';
import type { PipelineError } from '~/lib/api/types';
import { pipelineHasErrorsToShow, workflowsWithErrors } from '~/lib/pipeline';

import { configLineLocation, fieldLine } from '../../lib/config-anchor';
import GBadge from '../../ui/GBadge.vue';
import GButton from '../../ui/GButton.vue';
import GCard from '../../ui/GCard.vue';
import GEmptyState from '../../ui/GEmptyState.vue';

// The Errors tab (upstream PipelineErrors): runtime errors of the workflows first, then the parse
// errors and warnings with their type, location and message. An entry whose location names a
// file links to that line of the Config tab (the line of the field when the file has it).
const repo = requiredInject('repo');
const pipeline = requiredInject('pipeline');
const pipelineConfigs = requiredInject('pipeline-configs');

// The same error types whose data the upstream page reads.
const LOCATED = ['linter', 'deprecation', 'bad_habit', 'compiler'];
const DOCUMENTED = ['deprecation', 'bad_habit'];

interface ErrorData {
  file?: string;
  field?: string;
  docs?: string;
}

const runtimeErrorWorkflows = computed(() => workflowsWithErrors(pipeline.value));

const decodedConfigs = computed(
  () => new Map((pipelineConfigs.value ?? []).map((config) => [config.name, decode(config.data)])),
);

const parseErrors = computed(() =>
  (pipeline.value.errors ?? []).map((error: PipelineError) => {
    const data = LOCATED.includes(error.type) ? (error.data as ErrorData | undefined) : undefined;
    const file = data?.file || undefined;
    const field = data?.field || undefined;
    let to: RouteLocationRaw | undefined;
    if (file !== undefined) {
      const yaml = decodedConfigs.value.get(file);
      const line = yaml !== undefined && field !== undefined ? fieldLine(yaml, field) : undefined;
      to = configLineLocation(file, line);
    }
    return {
      error,
      file,
      field,
      docs: DOCUMENTED.includes(error.type) ? (data?.docs ?? '') : undefined,
      to,
    };
  }),
);

const { t } = useI18n();
useWPTitle(
  computed(() => [
    pipelineHasErrorsToShow(pipeline.value) ? t('repo.pipeline.errors') : t('repo.pipeline.warnings'),
    t('repo.pipeline.pipeline', { pipelineId: pipeline.value.number }),
    repo.value.full_name,
  ]),
);
</script>

<style scoped>
.g-perrors {
  display: flex;
  flex-direction: column;
  gap: 16px;
}

.g-perrors__row {
  display: flex;
  align-items: flex-start;
  gap: 12px;
  padding: 14px 18px;
  border-bottom: 1px solid var(--g-border);
}

.g-perrors__row:last-child {
  border-bottom: 0;
}

.g-perrors__icon {
  flex-shrink: 0;
  width: 18px;
  height: 18px;
  margin-top: 2px;
}

.g-perrors__icon--bad {
  color: var(--g-bad-text);
}

.g-perrors__icon--warn {
  color: var(--g-warn-text);
}

.g-perrors__main {
  display: flex;
  flex: 1;
  flex-direction: column;
  gap: 6px;
  min-width: 0;
}

.g-perrors__meta {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px 10px;
  color: var(--g-text-2);
  font-size: 13px;
}

.g-perrors__mono {
  font-family: var(--font-mono), monospace;
}

.g-perrors__location {
  display: inline-flex;
  flex-wrap: wrap;
  gap: 6px;
}

.g-perrors__field::before {
  content: '· ';
}

.g-perrors__location b {
  color: var(--g-text);
}

.g-perrors__message {
  color: var(--g-text);
  overflow-wrap: anywhere;
}

.g-perrors__box {
  margin: 0;
  padding: 10px 12px;
  overflow-x: auto;
  border-radius: var(--g-radius);
  background: var(--g-surface-2);
  color: var(--g-text);
  font:
    13px/20px var(--font-mono),
    monospace;
  white-space: pre-wrap;
  overflow-wrap: anywhere;
}

@media (max-width: 640px) {
  .g-perrors__row {
    flex-wrap: wrap;
  }

  .g-perrors__main {
    flex-basis: calc(100% - 30px);
  }

  .g-perrors__open {
    margin-left: 30px;
  }
}
</style>
