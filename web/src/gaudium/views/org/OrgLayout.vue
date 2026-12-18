<template>
  <router-view v-if="org && orgPermissions" />
</template>

<script lang="ts" setup>
import type { Ref } from 'vue';
import { computed, onMounted, ref, watch } from 'vue';

import useApiClient from '~/compositions/useApiClient';
import { provide } from '~/compositions/useInjectProvide';
import type { Org, OrgPermissions } from '~/lib/api/types';

import { setOrgCrumbName } from '../../layout/useBreadcrumbs';

// The organization wrapper (upstream views/org/OrgWrapper.vue): loads the organization and the
// user's permissions on it, provides both to the pages under /orgs/:orgId and gives the name to
// the breadcrumbs. Nothing renders before both arrive, as upstream; a failed request is reported
// by the global error handler.
const props = defineProps<{
  orgId: string;
}>();

const orgId = computed(() => Number.parseInt(props.orgId, 10));
const apiClient = useApiClient();

const org = ref<Org>();
const orgPermissions = ref<OrgPermissions>();
provide('org', org as Ref<Org>); // never undefined below: the template waits for it
provide('org-permissions', orgPermissions as Ref<OrgPermissions>);

async function load() {
  const loaded = await apiClient.getOrg(orgId.value);
  setOrgCrumbName(loaded.id, loaded.name);
  orgPermissions.value = await apiClient.getOrgPermissions(loaded.id);
  org.value = loaded;
}

onMounted(load);
watch(orgId, load);
</script>
