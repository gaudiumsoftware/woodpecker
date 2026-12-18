<template>
  <div class="g-manual">
    <PageHeader :title="$t('repo.manual_pipeline.title')" :description="$t('gaudium.repo.manual.description')" />
    <form v-if="!loading" class="g-manual__card" @submit.prevent="triggerManualPipeline">
      <GField :label="$t('repo.manual_pipeline.message.title')" :help="$t('repo.manual_pipeline.message.desc')">
        <GTextInput v-model="payload.message" :placeholder="$t('repo.manual_pipeline.message.title')" />
      </GField>

      <div class="g-manual__pair">
        <GField :label="$t('repo.manual_pipeline.select_branch')">
          <GSelect v-model="payload.branch" :options="branches" required data-field="branch" />
        </GField>
        <GField :label="$t('repo.manual_pipeline.workflow.title')" :help="$t('repo.manual_pipeline.workflow.desc')">
          <GSelect v-model="payload.workflow" :options="workflows" data-field="workflow" />
          <p v-if="workflowsWarning" class="g-manual__warning" role="status">
            <Icon name="alert" class="g-manual__warning-icon" />{{ workflowsWarning }}
          </p>
        </GField>
      </div>

      <GField :label="$t('repo.manual_pipeline.variables.title')" :help="$t('repo.manual_pipeline.variables.desc')">
        <template #default="{ id }">
          <GKeyValueEditor
            :id="id"
            v-model="payload.variables"
            :key-placeholder="$t('repo.manual_pipeline.variables.name')"
            :value-placeholder="$t('repo.manual_pipeline.variables.value')"
            :delete-title="$t('repo.manual_pipeline.variables.delete')"
            @update:is-valid="isVariablesValid = $event"
          />
        </template>
      </GField>

      <div class="g-manual__foot">
        <GButton :to="{ name: 'repo' }" :text="$t('cancel')" />
        <GButton
          type="submit"
          variant="primary"
          icon="manual-pipeline"
          :text="$t('repo.manual_pipeline.trigger')"
          :disabled="!isFormValid"
          data-field="submit"
        />
      </div>
    </form>
    <p v-else class="g-manual__loading" role="status">
      <Icon name="spinner" class="g-manual__spinner" />{{ $t('gaudium.ui.loading') }}
    </p>
    <p class="g-manual__note">
      <Icon name="info" class="g-manual__warning-icon" />{{ $t('gaudium.repo.manual.note') }}
    </p>
  </div>
</template>

<script lang="ts" setup>
import { computed, onMounted, ref, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import { useRouter } from 'vue-router';

import Icon from '~/components/atomic/Icon.vue';
import useApiClient from '~/compositions/useApiClient';
import { requiredInject } from '~/compositions/useInjectProvide';
import useNotifications from '~/compositions/useNotifications';
import { usePaginate } from '~/compositions/usePaginate';
import { useWPTitle } from '~/compositions/useWPTitle';
import type { WorkflowInfo } from '~/lib/api/types';

import PageHeader from '../../layout/PageHeader.vue';
import GButton from '../../ui/GButton.vue';
import GField from '../../ui/form/GField.vue';
import GKeyValueEditor from '../../ui/form/GKeyValueEditor.vue';
import GSelect from '../../ui/form/GSelect.vue';
import GTextInput from '../../ui/form/GTextInput.vue';

// Run a manual pipeline (upstream RepoManualPipeline): message, branch (all pages of branches,
// the default one selected), one workflow or all of them (reloaded on every branch change) and
// extra variables. Without push permission it goes home as the upstream page does.
const apiClient = useApiClient();
const notifications = useNotifications();
const { t } = useI18n();
const router = useRouter();

const repo = requiredInject('repo');
const repoPermissions = requiredInject('repo-permissions');

const branches = ref<{ text: string; value: string }[]>([]);
const workflows = ref<{ text: string; value: string }[]>([]);
const workflowsWarning = ref<string>();
const payload = ref<{ message: string; branch: string; variables: Record<string, string>; workflow: string }>({
  message: '',
  branch: repo.value.default_branch,
  variables: {},
  workflow: '',
});

const isVariablesValid = ref(true);
const isFormValid = computed(() => payload.value.branch !== '' && isVariablesValid.value);

const loading = ref(true);
onMounted(async () => {
  if (!repoPermissions.value.push) {
    notifications.notify({ type: 'error', title: t('repo.settings.not_allowed') });
    await router.replace({ name: 'home' });
    return;
  }

  const data = await usePaginate((page) => apiClient.getRepoBranches(repo.value.id, { page }));
  branches.value = data.map((branch) => ({ text: branch, value: branch }));
  loading.value = false;
});

async function loadWorkflows(branch: string) {
  const allWorkflows = { text: t('repo.manual_pipeline.workflow.all'), value: '' };
  payload.value.workflow = '';
  workflows.value = [allWorkflows];
  workflowsWarning.value = undefined;
  if (branch === '') {
    return;
  }

  let data: WorkflowInfo[] | undefined;
  try {
    data = await apiClient.getRepoWorkflows(repo.value.id, branch);
  } catch (error) {
    console.error('Failed to fetch repo workflows', error);
  }

  // Another branch was picked meanwhile; its own load owns the list.
  if (payload.value.branch !== branch) {
    return;
  }
  if (data === undefined) {
    workflowsWarning.value = t('repo.manual_pipeline.workflow.load_error');
    return;
  }
  workflows.value = [allWorkflows, ...data.map((workflow) => ({ text: workflow.name, value: workflow.name }))];
  if (data.length === 0) {
    workflowsWarning.value = t('repo.manual_pipeline.no_manual_workflows');
  }
}

watch(
  () => payload.value.branch,
  (branch) => {
    if (repoPermissions.value.push) {
      void loadWorkflows(branch);
    }
  },
  { immediate: true },
);

async function triggerManualPipeline() {
  loading.value = true;
  try {
    const pipeline = await apiClient.createPipeline(repo.value.id, { ...payload.value });

    if (typeof pipeline === 'string') {
      // A string is the empty answer (HTTP 204): no workflow runs on the manual event.
      await router.push({ name: 'repo' });
      notifications.notify({ type: 'warn', title: t('repo.manual_pipeline.no_manual_workflows') });
    } else {
      await router.push({ name: 'repo-pipeline', params: { pipelineId: pipeline.number } });
    }
  } catch {
    // The global API error handler already showed the error; the form comes back as it was.
  } finally {
    loading.value = false;
  }
}

useWPTitle(computed(() => [t('repo.manual_pipeline.trigger'), repo.value.full_name]));
</script>

<style scoped>
.g-manual {
  max-width: 720px;
}

.g-manual__card {
  display: flex;
  flex-direction: column;
  gap: 16px;
  padding: 20px;
  border: 1px solid var(--g-border);
  border-radius: var(--g-radius-lg);
  background: var(--g-surface);
  box-shadow: var(--g-shadow-sm);
}

.g-manual__pair {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 16px;
}

.g-manual__warning,
.g-manual__note {
  display: flex;
  align-items: flex-start;
  gap: 8px;
  margin: 8px 0 0;
  font-size: 13px;
}

.g-manual__warning {
  color: var(--g-warn-text);
}

.g-manual__note {
  margin-top: 16px;
  padding: 10px 14px;
  border-radius: var(--g-radius);
  background: var(--g-surface-2);
  color: var(--g-text-2);
}

.g-manual__warning-icon {
  flex-shrink: 0;
  width: 16px;
  height: 16px;
  margin-top: 1px;
}

.g-manual__foot {
  display: flex;
  flex-wrap: wrap;
  justify-content: flex-end;
  gap: 8px;
  margin: 4px -20px -20px;
  padding: 14px 20px;
  border-top: 1px solid var(--g-border);
  border-radius: 0 0 var(--g-radius-lg) var(--g-radius-lg);
  background: var(--g-bg);
}

.g-manual__loading {
  display: flex;
  justify-content: center;
  align-items: center;
  gap: 8px;
  padding: 24px;
  color: var(--g-text-2);
}

.g-manual__spinner {
  width: 18px;
  height: 18px;
  animation: spin 1s linear infinite;
}

@keyframes spin {
  to {
    transform: rotate(360deg);
  }
}

@media (max-width: 720px) {
  .g-manual__pair {
    grid-template-columns: minmax(0, 1fr);
  }
}

@media (prefers-reduced-motion: reduce) {
  .g-manual__spinner {
    animation: none;
  }
}
</style>
