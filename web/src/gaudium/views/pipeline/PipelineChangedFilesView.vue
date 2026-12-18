<template>
  <GCard
    v-if="files.length > 0"
    :title="$t('gaudium.pipeline.files.title', files.length)"
    :description="$t('gaudium.pipeline.files.commit', { commit: pipeline.commit.slice(0, 10) })"
  >
    <ChangedFileTree :nodes="tree" />
    <template #footer>
      <p class="g-pfiles__note"><Icon name="info" class="g-pfiles__icon" />{{ $t('gaudium.pipeline.files.note') }}</p>
    </template>
  </GCard>
  <GEmptyState
    v-else
    icon="file-edit-outline"
    :title="$t('gaudium.pipeline.files.empty')"
    :description="$t('gaudium.pipeline.files.empty_desc')"
  />
</template>

<script lang="ts" setup>
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';

import Icon from '~/components/atomic/Icon.vue';
import { requiredInject } from '~/compositions/useInjectProvide';
import { useWPTitle } from '~/compositions/useWPTitle';

import ChangedFileTree from '../../components/pipeline/ChangedFileTree.vue';
import { buildFileTree } from '../../lib/file-tree';
import GCard from '../../ui/GCard.vue';
import GEmptyState from '../../ui/GEmptyState.vue';

// The Changed files tab (upstream PipelineChangedFiles): the files the forge sent for the
// pipeline, as a tree with the number of files per folder. The wrapper hides the tab when the
// list is empty (cron and manual pipelines, for instance); a direct link shows the empty state.
const repo = requiredInject('repo');
const pipeline = requiredInject('pipeline');

const files = computed(() => pipeline.value.changed_files ?? []);
const tree = computed(() => buildFileTree(files.value));

const { t } = useI18n();
useWPTitle(
  computed(() => [
    t('repo.pipeline.files'),
    t('repo.pipeline.pipeline', { pipelineId: pipeline.value.number }),
    repo.value.full_name,
  ]),
);
</script>

<style scoped>
.g-pfiles__note {
  display: flex;
  align-items: center;
  gap: 6px;
  margin: 0;
  color: var(--g-text-2);
  font-size: 13px;
}

.g-pfiles__icon {
  flex-shrink: 0;
  width: 14px;
  height: 14px;
}
</style>
