<template>
  <RegistryManager scope="org" :org-id="org.id" :description="$t('org.settings.registries.desc')" />
</template>

<script lang="ts" setup>
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';

import { requiredInject } from '~/compositions/useInjectProvide';
import { useWPTitle } from '~/compositions/useWPTitle';

import RegistryManager from '../../features/registries/RegistryManager.vue';

// The organization registries (upstream OrgRegistries.vue): its own, plus the global ones
// read-only.
const org = requiredInject('org');
const { t } = useI18n();

useWPTitle(computed(() => [t('registries.registries'), org.value.name]));
</script>
