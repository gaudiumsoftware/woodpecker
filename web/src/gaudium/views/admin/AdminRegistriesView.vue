<template>
  <RegistryManager
    scope="global"
    :description="$t('admin.settings.registries.desc')"
    :warning="$t('admin.settings.registries.warning')"
  />
</template>

<script lang="ts" setup>
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';

import { useWPTitle } from '~/compositions/useWPTitle';

import RegistryManager from '../../features/registries/RegistryManager.vue';

// The global registry credentials (upstream AdminRegistries.vue), with the warning that every user
// can use them.
const { t } = useI18n();

useWPTitle(computed(() => [t('registries.registries'), t('admin.settings.settings')]));
</script>
