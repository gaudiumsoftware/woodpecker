<template>
  <RegistryManager scope="user" :org-id="orgId" :description="$t('user.settings.registries.desc')" />
</template>

<script lang="ts" setup>
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';

import useAuthentication from '~/compositions/useAuthentication';
import { useWPTitle } from '~/compositions/useWPTitle';

import RegistryManager from '../../features/registries/RegistryManager.vue';

// The user's own registries (upstream UserRegistries.vue), kept in the user's personal
// organization; the global ones do not show here, as upstream.
const { user } = useAuthentication();
if (!user) throw new Error('Unexpected: User should be authenticated');
const orgId = user.org_id;
const { t } = useI18n();

useWPTitle(computed(() => [t('registries.registries'), t('user.settings.settings')]));
</script>
