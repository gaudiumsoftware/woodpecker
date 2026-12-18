<template>
  <Scaffold v-if="pipeline && repo" :go-back="goBack" fluid-content full-width-header>
    <template #title>
      <span>
        <router-link :to="{ name: 'org', params: { orgId: repo.org_id } }" class="hover:underline">{{
          repo.owner
          /* eslint-disable-next-line @intlify/vue-i18n/no-raw-text */
        }}</router-link>
        /
        <router-link :to="{ name: 'repo' }" class="hover:underline">{{ repo.name }}</router-link>
      </span>
    </template>

    <div class="g-pwrap">
      <section class="g-phead">
        <span class="g-phead__badge" :class="`g-phead__badge--${tone}`">
          <PipelineStatusIcon :status="pipeline.status" />
        </span>

        <div class="g-phead__main">
          <div class="g-phead__meta">
            <span class="g-phead__status" :class="`g-phead__status--${tone}`" data-head="status">{{
              statusText(pipeline.status)
            }}</span>
            <span class="g-phead__mono">{{ $t('repo.pipeline.pipeline', { pipelineId }) }}</span>
            <router-link
              v-if="pipeline.parent"
              class="g-phead__link"
              data-head="parent"
              :to="{ name: 'repo-pipeline', params: { pipelineId: `${pipeline.parent}`, stepId: '' } }"
            >
              {{
                pipeline.partial_restart
                  ? $t('gaudium.pipeline.restart.failed_of', { number: pipeline.parent })
                  : $t('gaudium.pipeline.restart.of', { number: pipeline.parent })
              }}
            </router-link>
            <span v-if="pipeline.status === 'killed' && pipeline.cancel_info" data-head="cancel">
              <router-link
                v-if="pipeline.cancel_info.superseded_by"
                class="g-phead__link"
                :to="{
                  name: 'repo-pipeline',
                  params: { pipelineId: `${pipeline.cancel_info.superseded_by}`, stepId: '' },
                }"
              >
                {{ $t('repo.pipeline.cancel_info.superseded_by', { pipelineId: pipeline.cancel_info.superseded_by }) }}
              </router-link>
              <template v-else-if="pipeline.cancel_info.canceled_by_user">
                {{ $t('repo.pipeline.cancel_info.canceled_by_user', { user: pipeline.cancel_info.canceled_by_user }) }}
              </template>
              <template v-else-if="pipeline.cancel_info.canceled_by_step">
                {{ $t('repo.pipeline.cancel_info.canceled_by_step', { step: pipeline.cancel_info.canceled_by_step }) }}
              </template>
            </span>
          </div>

          <h2 class="g-phead__title" data-head="title">
            <RenderMarkdown :title="message" :content="shortMessage" inline />
          </h2>

          <div class="g-phead__meta">
            <span class="g-phead__author">
              <img v-if="pipeline.author_avatar" class="g-phead__avatar" :src="pipeline.author_avatar" alt="" />
              {{ pipeline.author }}
            </span>
            <span v-if="eventText" class="g-phead__chip">{{ eventText }}</span>
            <span v-if="prettyRef" class="g-phead__chip g-phead__mono" data-head="ref">{{ prettyRef }}</span>
            <a
              v-if="pipeline.forge_url"
              class="g-phead__link g-phead__mono"
              :href="pipeline.forge_url"
              target="_blank"
              rel="noopener noreferrer"
            >
              {{ shortCommit }}
            </a>
            <span v-else class="g-phead__mono">{{ shortCommit }}</span>
            <span :title="$t('repo.pipeline.created', { created })">{{ since }}</span>
            <span
              :title="
                durationElapsed > 0 ? $t('repo.pipeline.duration', { duration: durationAsNumber(durationElapsed) }) : ''
              "
            >
              {{ duration }}
            </span>
          </div>
        </div>

        <div v-if="repoPermissions.push && pipeline.status !== 'blocked'" class="g-phead__actions">
          <Button
            v-if="pipeline.status === 'pending' || pipeline.status === 'running'"
            :text="$t('repo.pipeline.actions.cancel')"
            :is-loading="isCancelingPipeline"
            @click="cancelPipeline"
          />
          <RestartMenu
            :can-restart-failed="pipelineCanRestartFailed(pipeline)"
            :is-restarting="isRestartingPipeline"
            :is-restarting-failed="isRestartingFailedWorkflows"
            @restart="restartPipeline"
            @restart-failed="restartFailedWorkflows"
          />
          <Button
            v-if="pipeline.status === 'success' && repo.allow_deploy"
            color="green"
            :text="$t('repo.pipeline.actions.deploy')"
            @click="showDeployPipelinePopup = true"
          />
          <DeployPipelinePopup
            :pipeline-number="pipelineId"
            :open="showDeployPipelinePopup"
            @close="showDeployPipelinePopup = false"
          />
        </div>
      </section>

      <nav class="g-ptabs" :aria-label="$t('gaudium.pipeline.tabs')">
        <router-link :to="{ name: 'repo-pipeline' }" class="g-ptabs__link">
          {{ $t('gaudium.pipeline.tab_workflows') }}
        </router-link>
        <router-link v-if="errorsTabCount > 0" :to="{ name: 'repo-pipeline-errors' }" class="g-ptabs__link">
          {{ pipelineHasErrorsToShow(pipeline) ? $t('repo.pipeline.errors') : $t('repo.pipeline.warnings') }}
          <em class="g-ptabs__count" :class="{ 'g-ptabs__count--bad': pipelineHasErrorsToShow(pipeline) }">{{
            errorsTabCount
          }}</em>
        </router-link>
        <router-link :to="{ name: 'repo-pipeline-config' }" class="g-ptabs__link">
          {{ $t('repo.pipeline.config') }}
          <em v-if="pipelineConfigs?.length" class="g-ptabs__count">{{ pipelineConfigs.length }}</em>
        </router-link>
        <router-link
          v-if="pipeline.changed_files && pipeline.changed_files.length > 0"
          :to="{ name: 'repo-pipeline-changed-files' }"
          class="g-ptabs__link"
        >
          {{ $t('repo.pipeline.files') }}
          <em class="g-ptabs__count">{{ pipeline.changed_files.length }}</em>
        </router-link>
        <router-link v-if="repoPermissions.push" :to="{ name: 'repo-pipeline-debug' }" class="g-ptabs__link">
          {{ $t('repo.pipeline.debug.title') }}
        </router-link>
      </nav>

      <router-view />
    </div>
  </Scaffold>
</template>

<script lang="ts" setup>
// Modelled on views/repo/pipeline/PipelineWrapper.vue: same props, provides, loading and actions,
// so the upstream tabs (config, changed files, errors, debug) work inside it unchanged.
import { computed, onMounted, ref, toRef, watch } from 'vue';
import type { Ref } from 'vue';
import { useI18n } from 'vue-i18n';
import { useRouter } from 'vue-router';

import Button from '~/components/atomic/Button.vue';
import RenderMarkdown from '~/components/atomic/RenderMarkdown.vue';
import DeployPipelinePopup from '~/components/layout/popups/DeployPipelinePopup.vue';
import Scaffold from '~/components/layout/scaffold/Scaffold.vue';
import PipelineStatusIcon from '~/components/repo/pipeline/PipelineStatusIcon.vue';
import { pipelineStatusColors } from '~/components/repo/pipeline/pipeline-status';
import useApiClient from '~/compositions/useApiClient';
import { useAsyncAction } from '~/compositions/useAsyncAction';
import { useDate } from '~/compositions/useDate';
import { useFavicon } from '~/compositions/useFavicon';
import { provide, requiredInject } from '~/compositions/useInjectProvide';
import useNotifications from '~/compositions/useNotifications';
import usePipeline from '~/compositions/usePipeline';
import { useRouteBack } from '~/compositions/useRouteBack';
import type { Pipeline, PipelineConfig } from '~/lib/api/types';
import { pipelineCanRestartFailed, pipelineHasErrorsToShow, workflowsWithErrors } from '~/lib/pipeline';
import { usePipelineStore } from '~/store/pipelines';

import RestartMenu from '../components/RestartMenu.vue';
import { useStatusText } from '../composables/useStatusText';

const props = defineProps<{
  repoId: string;
  pipelineId: string;
}>();

const apiClient = useApiClient();
const router = useRouter();
const notifications = useNotifications();
const favicon = useFavicon();
const { t } = useI18n();
const statusText = useStatusText();

const pipelineStore = usePipelineStore();
const { durationAsNumber } = useDate();
const pipelineId = toRef(props, 'pipelineId');
const repositoryId = computed(() => Number.parseInt(props.repoId, 10));
const repo = requiredInject('repo');
const repoPermissions = requiredInject('repo-permissions');

const pipeline = pipelineStore.getPipeline(repositoryId, pipelineId);
const { since, duration, durationElapsed, created, message, shortMessage, prettyRef } = usePipeline(pipeline);

const errorsTabCount = computed(
  () => (pipeline.value?.errors?.length ?? 0) + workflowsWithErrors(pipeline.value).length,
);
provide('pipeline', pipeline as Ref<Pipeline>); // can't be undefined because of v-if in template

const pipelineConfigs = ref<PipelineConfig[]>();
provide('pipeline-configs', pipelineConfigs);

watch(
  pipeline,
  () => {
    favicon.updateStatus(pipeline.value?.status);
  },
  { immediate: true },
);

const tone = computed(() => (pipeline.value ? pipelineStatusColors[pipeline.value.status] : 'gray'));
const shortCommit = computed(() => pipeline.value?.commit.slice(0, 7) ?? '');

const eventText = computed(() => {
  switch (pipeline.value?.event) {
    case 'push':
      return t('repo.pipeline.event.push');
    case 'tag':
      return t('repo.pipeline.event.tag');
    case 'pull_request':
      return t('repo.pipeline.event.pr');
    case 'pull_request_closed':
      return t('repo.pipeline.event.pr_closed');
    case 'pull_request_metadata':
      return t('repo.pipeline.event.pr_metadata');
    case 'deployment':
      return t('repo.pipeline.event.deploy');
    case 'cron':
      return t('repo.pipeline.event.cron');
    case 'manual':
      return t('repo.pipeline.event.manual');
    case 'release':
      return t('repo.pipeline.event.release');
    default:
      return undefined;
  }
});

const showDeployPipelinePopup = ref(false);

async function loadPipeline(): Promise<void> {
  await pipelineStore.loadPipeline(repo.value.id, Number.parseInt(pipelineId.value, 10));

  if (!pipeline.value?.number) {
    throw new Error('Unexpected: Pipeline number not found');
  }

  pipelineConfigs.value = await apiClient.getPipelineConfig(repo.value.id, pipeline.value.number);
}

const { doSubmit: cancelPipeline, isLoading: isCancelingPipeline } = useAsyncAction(async () => {
  if (!pipeline.value?.number) {
    throw new Error('Unexpected: Pipeline number not found');
  }

  await apiClient.cancelPipeline(repo.value.id, pipeline.value.number);
  notifications.notify({ title: t('repo.pipeline.actions.cancel_success'), type: 'success' });
});

const { doSubmit: restartPipeline, isLoading: isRestartingPipeline } = useAsyncAction(async () => {
  const newPipeline = await apiClient.restartPipeline(repo.value.id, pipelineId.value, {
    fork: true,
  });
  notifications.notify({ title: t('repo.pipeline.actions.restart_success'), type: 'success' });
  await router.push({
    name: 'repo-pipeline',
    params: { pipelineId: newPipeline.number },
  });
});

const { doSubmit: restartFailedWorkflows, isLoading: isRestartingFailedWorkflows } = useAsyncAction(async () => {
  const newPipeline = await apiClient.restartFailedWorkflows(repo.value.id, pipelineId.value, {
    fork: true,
  });
  notifications.notify({ title: t('repo.pipeline.actions.restart_success'), type: 'success' });
  await router.push({
    name: 'repo-pipeline',
    params: { pipelineId: newPipeline.number },
  });
});

onMounted(loadPipeline);
watch([repositoryId, pipelineId], loadPipeline);

const goBack = useRouteBack({ name: 'repo' });
</script>

<style scoped>
.g-pwrap {
  width: 100%;
  max-width: 1440px;
  margin: 0 auto;
  padding: 0 16px 64px;
}

@media (min-width: 768px) {
  .g-pwrap {
    padding: 0 28px 64px;
  }
}

.g-phead {
  display: flex;
  flex-wrap: wrap;
  align-items: flex-start;
  gap: 16px;
  padding: 24px 0 18px;
}

.g-phead__badge {
  display: grid;
  flex: 0 0 auto;
  place-items: center;
  width: 44px;
  height: 44px;
  border: 1px solid var(--g-border);
  border-radius: var(--g-radius-lg);
  background: var(--g-surface-2);
}

.g-phead__badge--green {
  border-color: var(--g-ok-line);
  background: var(--g-ok-soft);
}
.g-phead__badge--red {
  border-color: var(--g-bad-line);
  background: var(--g-bad-soft);
}
.g-phead__badge--blue {
  border-color: var(--g-accent-line);
  background: var(--g-accent-soft);
}
.g-phead__badge--orange {
  border-color: var(--g-warn-line);
  background: var(--g-warn-soft);
}

.g-phead__main {
  display: flex;
  flex: 1 1 560px;
  flex-direction: column;
  gap: 6px;
  min-width: 0;
}

.g-phead__meta {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px 14px;
  color: var(--g-text-2);
  font-size: 13px;
}

.g-phead__status {
  font-weight: 600;
}
.g-phead__status--green {
  color: var(--g-ok-text);
}
.g-phead__status--red {
  color: var(--g-bad-text);
}
.g-phead__status--blue {
  color: var(--g-accent-text);
}
.g-phead__status--orange {
  color: var(--g-warn-text);
}
.g-phead__status--gray {
  color: var(--g-text-2);
}

.g-phead__mono {
  font-family: var(--font-mono);
}

.g-phead__title {
  margin: 0;
  overflow: hidden;
  color: var(--g-text);
  font-size: 22px;
  font-weight: 600;
  letter-spacing: -0.01em;
  line-height: 1.3;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.g-phead__author {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  color: var(--g-text);
}

.g-phead__avatar {
  width: 20px;
  height: 20px;
  border-radius: 999px;
}

.g-phead__chip {
  padding: 1px 7px;
  border-radius: var(--g-radius-sm);
  background: var(--g-surface-2);
  color: var(--g-text);
  font-size: 12px;
  line-height: 20px;
}

.g-phead__link {
  color: var(--g-accent-text);
  text-decoration: underline;
  text-underline-offset: 2px;
}

.g-phead__actions {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
}

.g-ptabs {
  display: flex;
  gap: 4px;
  margin-bottom: 16px;
  overflow-x: auto;
  border-bottom: 1px solid var(--g-border);
  scrollbar-width: none;
}

.g-ptabs__link {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  margin-bottom: -1px;
  padding: 10px 12px;
  border-bottom: 2px solid transparent;
  color: var(--g-text-2);
  font-weight: 500;
  white-space: nowrap;
}

.g-ptabs__link:hover {
  color: var(--g-text);
}

.g-ptabs__link:focus-visible {
  outline: 2px solid var(--g-focus);
  outline-offset: -2px;
}

.g-ptabs__link[aria-current='page'] {
  border-bottom-color: var(--g-text);
  color: var(--g-text);
}

.g-ptabs__count {
  padding: 0 6px;
  border-radius: 999px;
  background: var(--g-surface-2);
  color: var(--g-text-2);
  font-size: 12px;
  font-style: normal;
  line-height: 18px;
}

.g-ptabs__count--bad {
  background: var(--g-bad-soft);
  color: var(--g-bad-text);
}
</style>
