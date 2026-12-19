<template>
  <SecretManager scope="user" :org-id="orgId" :description="$t('user.settings.secrets.desc')" />
</template>

<script lang="ts" setup>
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';

import useAuthentication from '~/compositions/useAuthentication';
import { useWPTitle } from '~/compositions/useWPTitle';

import SecretManager from '../../features/secrets/SecretManager.vue';

// The user's own secrets (upstream UserSecrets.vue), kept in the user's personal organization.
const { user } = useAuthentication();
if (!user) throw new Error('Unexpected: User should be authenticated');
const orgId = user.org_id;
const { t } = useI18n();

useWPTitle(computed(() => [t('secrets.secrets'), t('user.settings.settings')]));
</script>
