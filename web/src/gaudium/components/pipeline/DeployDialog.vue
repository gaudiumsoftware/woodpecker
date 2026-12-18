<template>
  <GDialog
    :open="open"
    :title="$t('repo.deploy_pipeline.title', { pipelineId: pipelineNumber })"
    size="md"
    @update:open="emit('update:open', $event)"
  >
    <form :id="formId" class="g-deploy" @submit.prevent="deploy">
      <p v-if="commit" class="g-deploy__intro">
        {{ $t('gaudium.pipeline.deploy.intro', { event: 'deployment', commit: commit.slice(0, 10) }) }}
      </p>
      <GField :label="$t('repo.deploy_pipeline.enter_target')">
        <GTextInput
          v-model="payload.environment"
          required
          aria-required="true"
          :placeholder="$t('gaudium.pipeline.deploy.target_placeholder')"
          data-field="environment"
        />
      </GField>
      <GField :label="$t('repo.deploy_pipeline.enter_task')">
        <GTextInput
          v-model="payload.task"
          :placeholder="$t('gaudium.pipeline.deploy.task_placeholder')"
          data-field="task"
        />
      </GField>
      <GField :label="$t('repo.deploy_pipeline.variables.title')" :help="$t('repo.deploy_pipeline.variables.desc')">
        <template #default="{ id }">
          <GKeyValueEditor
            :id="id"
            v-model="payload.variables"
            :key-placeholder="$t('repo.deploy_pipeline.variables.name')"
            :value-placeholder="$t('repo.deploy_pipeline.variables.value')"
            :delete-title="$t('repo.deploy_pipeline.variables.delete')"
            @update:is-valid="isVariablesValid = $event"
          />
        </template>
      </GField>
    </form>
    <template #footer>
      <GButton :text="$t('cancel')" @click="emit('update:open', false)" />
      <GButton
        type="submit"
        :form="formId"
        variant="primary"
        icon="deployment"
        :text="$t('repo.deploy_pipeline.trigger')"
        :disabled="!isFormValid"
        :loading="submitting"
        data-field="submit"
      />
    </template>
  </GDialog>
</template>

<script lang="ts" setup>
import { computed, ref, useId } from 'vue';
import { useRouter } from 'vue-router';

import useApiClient from '~/compositions/useApiClient';
import { requiredInject } from '~/compositions/useInjectProvide';

import GButton from '../../ui/GButton.vue';
import GDialog from '../../ui/GDialog.vue';
import GField from '../../ui/form/GField.vue';
import GKeyValueEditor from '../../ui/form/GKeyValueEditor.vue';
import GTextInput from '../../ui/form/GTextInput.vue';

// Deploy a pipeline (upstream DeployPipelinePopup): target environment (required), task and
// extra variables; the same API call, then the new pipeline. The values stay between openings,
// as upstream. An API error goes to the global toast and the form stays usable.
const props = defineProps<{
  open: boolean;
  pipelineNumber: string;
  commit?: string;
}>();

const emit = defineEmits<{
  'update:open': [value: boolean];
}>();

const apiClient = useApiClient();
const repo = requiredInject('repo');
const router = useRouter();
const formId = useId();

const payload = ref<{ id: string; environment: string; task: string; variables: Record<string, string> }>({
  id: '',
  environment: '',
  task: '',
  variables: {},
});
const isVariablesValid = ref(true);
const isFormValid = computed(() => payload.value.environment.trim() !== '' && isVariablesValid.value);
const submitting = ref(false);

async function deploy() {
  if (!isFormValid.value || submitting.value) return;
  submitting.value = true;
  try {
    const newPipeline = await apiClient.deployPipeline(repo.value.id, props.pipelineNumber, { ...payload.value });
    emit('update:open', false);
    await router.push({ name: 'repo-pipeline', params: { pipelineId: newPipeline.number } });
  } catch {
    // The API error handler of the app already showed the toast.
  } finally {
    submitting.value = false;
  }
}
</script>

<style scoped>
.g-deploy {
  display: flex;
  flex-direction: column;
  gap: 16px;
}

.g-deploy__intro {
  margin: 0;
  color: var(--g-text-2);
}
</style>
