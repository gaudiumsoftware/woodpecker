<template>
  <div v-if="configs" class="g-pconfig">
    <template v-if="configs.length > 0">
      <GCodeBlock
        v-for="config in configs"
        :key="config.hash"
        :title="config.name"
        :anchor-prefix="configAnchorPrefix(config.name)"
        :code="config.data"
        :data-config="config.name"
      />
      <p class="g-pconfig__note">
        {{ $t('gaudium.pipeline.config.note', { commit: pipeline.commit.slice(0, 10) }) }}
      </p>
    </template>
    <GEmptyState
      v-else
      icon="file-cog-outline"
      :title="$t('gaudium.pipeline.config.empty')"
      :description="$t('gaudium.pipeline.config.empty_desc')"
    />
  </div>
</template>

<script lang="ts" setup>
import { decode } from 'js-base64';
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';

import { requiredInject } from '~/compositions/useInjectProvide';
import { useWPTitle } from '~/compositions/useWPTitle';

import { configAnchorPrefix } from '../../lib/config-anchor';
import GCodeBlock from '../../ui/GCodeBlock.vue';
import GEmptyState from '../../ui/GEmptyState.vue';

// The Config tab (upstream PipelineConfig): every configuration file of the pipeline, decoded,
// with highlight, line anchors and copy. Nothing shows while the files load.
const repo = requiredInject('repo');
const pipeline = requiredInject('pipeline');
const pipelineConfigs = requiredInject('pipeline-configs');

const configs = computed(() => pipelineConfigs.value?.map((config) => ({ ...config, data: decode(config.data) })));

const { t } = useI18n();
useWPTitle(
  computed(() => [
    t('repo.pipeline.config'),
    t('repo.pipeline.pipeline', { pipelineId: pipeline.value.number }),
    repo.value.full_name,
  ]),
);
</script>

<style scoped>
.g-pconfig {
  display: flex;
  flex-direction: column;
  gap: 16px;
}

.g-pconfig__note {
  margin: 0;
  color: var(--g-text-2);
  font-size: 13px;
}
</style>
