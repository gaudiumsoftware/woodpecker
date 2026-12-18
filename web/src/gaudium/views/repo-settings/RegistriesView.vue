<template>
  <RegistryManager
    scope="repo"
    :repo-id="repo.id"
    :org-id="repo.org_id"
    :title="$t('registries.credentials')"
    :description="$t('registries.desc')"
  />
</template>

<script lang="ts" setup>
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';

import { requiredInject } from '~/compositions/useInjectProvide';
import { useWPTitle } from '~/compositions/useWPTitle';

import RegistryManager from '../../features/registries/RegistryManager.vue';

// The repository registry credentials (upstream repo Registries.vue): its own, plus the
// organization and global ones read-only.
const repo = requiredInject('repo');
const { t } = useI18n();

useWPTitle(computed(() => [t('registries.registries'), repo.value.full_name]));
</script>
