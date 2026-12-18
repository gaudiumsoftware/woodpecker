<template>
  <CronManager :repo="repo" @changed="reloadCounts?.()" />
</template>

<script lang="ts" setup>
import { computed, inject } from 'vue';
import { useI18n } from 'vue-i18n';

import { requiredInject } from '~/compositions/useInjectProvide';
import { useWPTitle } from '~/compositions/useWPTitle';

import CronManager from '../../features/crons/CronManager.vue';
import { RELOAD_SETTINGS_COUNTS } from './settings-counts';

// The repository crons (upstream repo Crons.vue).
const repo = requiredInject('repo');
const reloadCounts = inject(RELOAD_SETTINGS_COUNTS, undefined);
const { t } = useI18n();

useWPTitle(computed(() => [t('repo.settings.crons.crons'), repo.value.full_name]));
</script>
