<template>
  <AgentManager scope="user" :org-id="orgId" :description="$t('user.settings.agents.desc')" />
</template>

<script lang="ts" setup>
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';

import useAuthentication from '~/compositions/useAuthentication';
import { useWPTitle } from '~/compositions/useWPTitle';

import AgentManager from '../../features/agents/AgentManager.vue';

// The agents of the user's account (upstream UserAgents.vue), registered on the user's personal
// organization; the manager loads that organization for the switch that keeps the user's
// pipelines on them.
const { user } = useAuthentication();
if (!user) throw new Error('Unexpected: User should be authenticated');
const orgId = user.org_id;
const { t } = useI18n();

useWPTitle(computed(() => [t('admin.settings.agents.agents'), t('user.settings.settings')]));
</script>
