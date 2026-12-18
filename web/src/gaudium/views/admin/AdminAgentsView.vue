<template>
  <AgentManager scope="admin" :description="$t('admin.settings.agents.desc')" @changed="reloadCounts?.()" />
</template>

<script lang="ts" setup>
import { computed, inject } from 'vue';
import { useI18n } from 'vue-i18n';

import { useWPTitle } from '~/compositions/useWPTitle';

import AgentManager from '../../features/agents/AgentManager.vue';
import { RELOAD_ADMIN_COUNTS } from './admin-counts';

// Every agent of the server (upstream AdminAgents.vue); a change recounts the side menu.
const { t } = useI18n();
const reloadCounts = inject(RELOAD_ADMIN_COUNTS, undefined);

useWPTitle(computed(() => [t('admin.settings.agents.agents'), t('admin.settings.settings')]));
</script>
