<template>
  <SecretManager
    scope="repo"
    :repo-id="repo.id"
    :org-id="repo.org_id"
    :description="$t('secrets.desc')"
    @changed="reloadCounts?.()"
  />
</template>

<script lang="ts" setup>
import { computed, inject } from 'vue';
import { useI18n } from 'vue-i18n';

import { requiredInject } from '~/compositions/useInjectProvide';
import { useWPTitle } from '~/compositions/useWPTitle';

import SecretManager from '../../features/secrets/SecretManager.vue';
import { RELOAD_SETTINGS_COUNTS } from './settings-counts';

// The repository secrets (upstream repo Secrets.vue): its own, plus the organization and global
// ones read-only.
const repo = requiredInject('repo');
const reloadCounts = inject(RELOAD_SETTINGS_COUNTS, undefined);
const { t } = useI18n();

useWPTitle(computed(() => [t('secrets.secrets'), repo.value.full_name]));
</script>
