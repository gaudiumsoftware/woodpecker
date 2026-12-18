<template>
  <div v-if="repoPermissions.push" class="g-pdebug">
    <GCard
      :title="$t('repo.pipeline.debug.metadata_exec_title')"
      :description="$t('repo.pipeline.debug.metadata_exec_desc')"
    >
      <GCodeBlock
        :code="cliExecWithMetadata"
        language="text"
        :numbered="false"
        :label="$t('repo.pipeline.debug.metadata_exec_title')"
        data-debug="command"
      />
      <div class="g-pdebug__actions">
        <GButton
          icon="download"
          :loading="isLoading"
          :text="$t('repo.pipeline.debug.download_metadata')"
          data-debug="download"
          @click="downloadMetadata"
        />
      </div>
    </GCard>
    <GCard
      v-if="pipeline.version"
      :title="$t('repo.pipeline.version_header')"
      :description="$t('repo.pipeline.version')"
    >
      <pre class="g-pdebug__version" data-debug="version">{{ pipeline.version }}</pre>
    </GCard>
  </div>
  <GEmptyState v-else icon="bug-outline" :title="$t('repo.pipeline.debug.no_permission')" data-debug="no-permission" />
</template>

<script lang="ts" setup>
import { computed, ref } from 'vue';
import { useI18n } from 'vue-i18n';

import useApiClient from '~/compositions/useApiClient';
import { requiredInject } from '~/compositions/useInjectProvide';
import useNotifications from '~/compositions/useNotifications';
import { useWPTitle } from '~/compositions/useWPTitle';

import GButton from '../../ui/GButton.vue';
import GCard from '../../ui/GCard.vue';
import GCodeBlock from '../../ui/GCodeBlock.vue';
import GEmptyState from '../../ui/GEmptyState.vue';

// The Debug tab (upstream PipelineDebug): the CLI command to run the pipeline locally, the
// download of its metadata and the Woodpecker version it ran on, only with push permission (the
// route also requires a login), with the same API call and toasts.
const { t } = useI18n();
const apiClient = useApiClient();
const notifications = useNotifications();

const repo = requiredInject('repo');
const pipeline = requiredInject('pipeline');
const repoPermissions = requiredInject('repo-permissions');

const isLoading = ref(false);

const metadataFileName = computed(
  () => `${repo.value.full_name.replaceAll('/', '-')}-pipeline-${pipeline.value.number}-metadata.json`,
);
const cliExecWithMetadata = computed(() => `# woodpecker-cli exec --metadata-file ${metadataFileName.value}`);

async function downloadMetadata() {
  if (!repoPermissions.value.push) {
    notifications.notify({ type: 'error', title: t('repo.pipeline.debug.metadata_download_error') });
    return;
  }

  isLoading.value = true;
  try {
    const metadata: unknown = await apiClient.getPipelineMetadata(repo.value.id, pipeline.value.number);

    const blob = new Blob([JSON.stringify(metadata, null, 2)], { type: 'application/json' });
    const url = window.URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = metadataFileName.value;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    window.URL.revokeObjectURL(url);

    notifications.notify({ type: 'success', title: t('repo.pipeline.debug.metadata_download_successful') });
  } catch (error) {
    console.error('Error fetching metadata:', error);
    notifications.notify({ type: 'error', title: t('repo.pipeline.debug.metadata_download_error') });
  } finally {
    isLoading.value = false;
  }
}

useWPTitle(
  computed(() => [
    t('repo.pipeline.debug.title'),
    t('repo.pipeline.pipeline', { pipelineId: pipeline.value.number }),
    repo.value.full_name,
  ]),
);
</script>

<style scoped>
.g-pdebug {
  display: flex;
  flex-direction: column;
  gap: 16px;
}

.g-pdebug__actions {
  margin-top: 12px;
}

.g-pdebug__version {
  margin: 0;
  padding: 10px 12px;
  border-radius: var(--g-radius);
  background: var(--g-surface-2);
  color: var(--g-text);
  font:
    13px/20px var(--font-mono),
    monospace;
}
</style>
