<template>
  <AgentManager v-model:org="org" scope="org" :org-id="org.id" :description="$t('org.settings.agents.desc')" />
</template>

<script lang="ts" setup>
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';

import { requiredInject } from '~/compositions/useInjectProvide';
import { useWPTitle } from '~/compositions/useWPTitle';

import AgentManager from '../../features/agents/AgentManager.vue';

// The organization agents (upstream OrgAgents.vue), with the switch that keeps the organization's
// pipelines on them; the switch updates the organization the wrapper provides.
const org = requiredInject('org');
const { t } = useI18n();

useWPTitle(computed(() => [t('admin.settings.agents.agents'), org.value.name]));
</script>
