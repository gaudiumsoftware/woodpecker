<template>
  <section v-if="state" class="g-special" :class="`g-special--${state}`" :data-state="state">
    <template v-if="state === 'blocked'">
      <h3 class="g-special__title">{{ $t('repo.pipeline.protected.awaits') }}</h3>
      <p v-if="rule" class="g-special__text">{{ $t('gaudium.pipeline.blocked.reason', { rule }) }}</p>
      <RouterLink v-if="changedFiles > 0" class="g-special__link" :to="{ name: 'repo-pipeline-changed-files' }">
        {{ $t('gaudium.pipeline.blocked.changed_files', changedFiles) }}
      </RouterLink>
      <div v-if="repoPermissions.push" class="g-special__actions">
        <Button
          color="green"
          :text="$t('repo.pipeline.protected.approve')"
          :is-loading="isApproving"
          @click="approve"
        />
        <Button color="red" :text="$t('repo.pipeline.protected.decline')" :is-loading="isDeclining" @click="decline" />
      </div>
    </template>

    <p v-else-if="state === 'declined'" class="g-special__title">{{ $t('repo.pipeline.protected.declined') }}</p>

    <PipelineErrors v-else-if="state === 'error'" />

    <p v-else-if="state === 'superseded'" class="g-special__text">
      <RouterLink
        class="g-special__link"
        :to="{ name: 'repo-pipeline', params: { pipelineId: `${supersededBy}`, stepId: '' } }"
      >
        {{ $t('repo.pipeline.cancel_info.superseded_by', { pipelineId: supersededBy }) }}
      </RouterLink>
    </p>
  </section>
</template>

<script lang="ts" setup>
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';

import Button from '~/components/atomic/Button.vue';
import useApiClient from '~/compositions/useApiClient';
import { useAsyncAction } from '~/compositions/useAsyncAction';
import { requiredInject } from '~/compositions/useInjectProvide';
import useNotifications from '~/compositions/useNotifications';
import type { Pipeline } from '~/lib/api/types';
import { RepoRequireApproval } from '~/lib/api/types';
import PipelineErrors from '~/views/repo/pipeline/PipelineErrors.vue';

import { specialState } from '../lib/special-state';

const { pipeline } = defineProps<{
  pipeline: Pipeline;
}>();

const { t } = useI18n();
const apiClient = useApiClient();
const notifications = useNotifications();
const repo = requiredInject('repo');
const repoPermissions = requiredInject('repo-permissions');

const state = computed(() => specialState(pipeline));
const changedFiles = computed(() => pipeline.changed_files?.length ?? 0);
const supersededBy = computed(() => pipeline.cancel_info?.superseded_by ?? 0);

const rule = computed(() => {
  switch (repo.value.require_approval) {
    case RepoRequireApproval.Forks:
      return t('require_approval.forks');
    case RepoRequireApproval.PullRequests:
      return t('require_approval.pull_requests');
    case RepoRequireApproval.AllEvents:
      return t('require_approval.all_events');
    default:
      return undefined;
  }
});

// Same calls as the upstream page (views/repo/pipeline/Pipeline.vue); an API error reaches the
// user through the client's error handler.
const { doSubmit: approve, isLoading: isApproving } = useAsyncAction(async () => {
  await apiClient.approvePipeline(repo.value.id, `${pipeline.number}`);
  notifications.notify({ title: t('repo.pipeline.protected.approve_success'), type: 'success' });
});

const { doSubmit: decline, isLoading: isDeclining } = useAsyncAction(async () => {
  await apiClient.declinePipeline(repo.value.id, `${pipeline.number}`);
  notifications.notify({ title: t('repo.pipeline.protected.decline_success'), type: 'success' });
});
</script>

<style scoped>
.g-special {
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 16px;
  border: 1px solid var(--g-border);
  border-radius: var(--g-radius);
  background: var(--g-surface);
}

.g-special--blocked {
  border-color: var(--g-warn-line);
  background: var(--g-warn-soft);
}

.g-special--declined {
  border-color: var(--g-bad-line);
  background: var(--g-bad-soft);
}

.g-special--error {
  padding: 0;
  border: 0;
  background: transparent;
}

.g-special__title {
  margin: 0;
  color: var(--g-text);
  font-size: 15px;
  font-weight: 600;
}

.g-special__text {
  margin: 0;
  color: var(--g-text-2);
  font-size: 13px;
}

.g-special__link {
  color: var(--g-accent-text);
  font-size: 13px;
  text-decoration: underline;
  text-underline-offset: 2px;
}

.g-special__actions {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  margin-top: 4px;
}
</style>
