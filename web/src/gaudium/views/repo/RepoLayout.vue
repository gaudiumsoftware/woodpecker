<template>
  <div v-if="repo && repoPermissions && route.meta.repoHeader" class="g-repo">
    <section class="g-repo__head" :aria-label="repo.full_name">
      <div class="g-repo__top">
        <span class="g-repo__logo" aria-hidden="true"><Icon name="repo" /></span>
        <div class="g-repo__titles">
          <h1 class="g-repo__name">{{ repo.name }}</h1>
          <div class="g-repo__meta">
            <router-link :to="{ name: 'org', params: { orgId: repo.org_id } }" class="g-repo__owner" data-repo="owner">
              {{ repo.owner }}
            </router-link>
            <span v-if="repo.default_branch" class="g-repo__chip" :title="$t('gaudium.repo.default_branch')">
              <Icon name="branch" class="g-repo__chip-icon" />{{ repo.default_branch }}
            </span>
            <span data-repo="visibility">{{ visibilityText }}</span>
          </div>
        </div>
        <div class="g-repo__actions">
          <a v-if="badgeUrl" :href="badgeUrl" target="_blank" rel="noopener noreferrer" class="g-repo__badge">
            <img :src="badgeUrl" :alt="$t('gaudium.repo.badge')" />
          </a>
          <GButton
            :href="httpUrl(repo.forge_url)"
            :icon="forgeIcon"
            :text="forgeName"
            :title="$t('repo.open_in_forge')"
            target="_blank"
            rel="noopener noreferrer"
            data-repo="forge"
          />
          <GButton
            v-if="repoPermissions.admin"
            :to="{ name: 'repo-settings' }"
            icon="settings"
            :text="$t('settings')"
            data-repo="settings"
          />
          <GButton
            v-if="repoPermissions.push && route.name !== 'repo-manual'"
            :to="{ name: 'repo-manual' }"
            variant="primary"
            icon="manual-pipeline"
            :text="$t('repo.manual_pipeline.trigger')"
            data-repo="run"
          />
          <GButton
            v-else-if="repoPermissions.push"
            :to="{ name: 'repo' }"
            icon="back"
            :text="$t('repo.manual_pipeline.show_pipelines')"
            data-repo="show-pipelines"
          />
        </div>
      </div>
      <GTabs :tabs="tabs" :label="$t('gaudium.repo.sections')" class="g-repo__tabs" />
    </section>

    <p v-if="permSyncFailed" class="g-repo__warning" role="status">
      <Icon name="alert" class="g-repo__warning-icon" />{{ $t('repo.perm_sync_failed') }}
    </p>
    <router-view />
  </div>
  <router-view v-else-if="repo && repoPermissions" />
</template>

<script lang="ts" setup>
import type { Ref } from 'vue';
import { computed, onMounted, ref, toRef, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import { useRoute, useRouter } from 'vue-router';

import Icon from '~/components/atomic/Icon.vue';
import type { IconNames } from '~/components/atomic/Icon.vue';
import useApiClient from '~/compositions/useApiClient';
import useAuthentication from '~/compositions/useAuthentication';
import useConfig from '~/compositions/useConfig';
import { useForgeStore } from '~/compositions/useForgeStore';
import { provide } from '~/compositions/useInjectProvide';
import useNotifications from '~/compositions/useNotifications';
import useRepos from '~/compositions/useRepos';
import { RepoVisibility } from '~/lib/api/types';
import type { Forge, Repo, RepoPermissions } from '~/lib/api/types';
import { httpUrl } from '~/lib/utils';
import { usePipelineStore } from '~/store/pipelines';
import { useRepoStore } from '~/store/repos';

import GButton from '../../ui/GButton.vue';
import GTabs from '../../ui/GTabs.vue';
import type { TabItem } from '../../ui/types';

// The repository wrapper (upstream views/repo/RepoWrapper.vue): checks access, loads the
// repository, its permissions and the first page of pipelines into the upstream stores, provides
// them to every page under /repos/:repoId (ours and the upstream ones not ported yet) and records
// the visit for the home. The header and the tabs show only on the routes with `repoHeader`; the
// pipeline and settings pages draw their own.
const props = defineProps<{
  repoId: string;
}>();

const repositoryId = computed(() => Number.parseInt(toRef(props, 'repoId').value, 10));
const repoStore = useRepoStore();
const pipelineStore = usePipelineStore();
const apiClient = useApiClient();
const notifications = useNotifications();
const { isAuthenticated, user } = useAuthentication();
const route = useRoute();
const router = useRouter();
const { t } = useI18n();
const config = useConfig();
const forgeStore = useForgeStore();
const { updateLastAccess } = useRepos();

const repo = repoStore.getRepo(repositoryId);
const repoPermissions = ref<RepoPermissions>();
const pipelines = pipelineStore.getRepoPipelines(repositoryId);
provide('repo', repo as Ref<Repo>); // never undefined below: the template waits for it
provide('repo-permissions', repoPermissions as Ref<RepoPermissions>);
provide('pipelines', pipelines);

const forge = ref<Forge>();

async function loadRepo() {
  repoPermissions.value = await apiClient.getRepoPermissions(repositoryId.value);
  if (!repoPermissions.value.pull) {
    notifications.notify({ type: 'error', title: t('repo.not_allowed') });
    // Without access and not signed in, the login page brings the user back here.
    if (!isAuthenticated) {
      await router.replace({ name: 'login', query: { url: route.fullPath } });
      return;
    }
    await router.replace({ name: 'home' });
    return;
  }

  await repoStore.loadRepo(repositoryId.value);
  await pipelineStore.loadRepoPipelines(repositoryId.value);

  if (repo.value) {
    forge.value = (await forgeStore.getForge(repo.value.forge_id)).value;
  }
  updateLastAccess(repositoryId.value);
}

// A missing repository (404) or another API error is reported by the global error handler of
// GaudiumApp, as in the upstream app, and the page stays empty.
function load() {
  loadRepo().catch(() => undefined);
}

onMounted(load);
watch(repositoryId, load);

// The server syncs permissions older than the interval with the forge on every request, so a
// timestamp still outdated means the sync failed.
const permSyncFailed = computed(() => {
  if (!user || user.admin || !repo.value || !repoPermissions.value || user.forge_id !== repo.value.forge_id) {
    return false;
  }
  return repoPermissions.value.synced + config.permSyncInterval < Date.now() / 1000;
});

const badgeUrl = computed(() => repo.value && `${config.rootPath}/api/badges/${repo.value.id}/status.svg`);

const FORGE_NAMES: Record<string, string> = {
  github: 'GitHub',
  gitlab: 'GitLab',
  gitea: 'Gitea',
  forgejo: 'Forgejo',
  bitbucket: 'Bitbucket',
  'bitbucket-dc': 'Bitbucket',
};

const forgeIcon = computed<IconNames>(() => (forge.value && forge.value.type !== 'addon' ? forge.value.type : 'repo'));
const forgeName = computed(() => FORGE_NAMES[forge.value?.type ?? ''] ?? t('gaudium.repo.forge'));

const visibilityText = computed(() => {
  switch (repo.value?.visibility) {
    case RepoVisibility.Private:
      return t('repo.visibility.private.private');
    case RepoVisibility.Internal:
      return t('repo.visibility.internal.internal');
    default:
      return t('repo.visibility.public.public');
  }
});

// Pull requests only when the forge supports them and the repository runs pipelines for them.
const tabs = computed<TabItem[]>(() => [
  { label: t('gaudium.repo.tabs.pipelines'), to: { name: 'repo' }, exact: true },
  { label: t('repo.branches'), to: { name: 'repo-branches' } },
  ...(repo.value?.pr_enabled && repo.value.allow_pr
    ? [{ label: t('repo.pull_requests'), to: { name: 'repo-pull-requests' } }]
    : []),
]);
</script>

<style scoped>
.g-repo {
  width: 100%;
  max-width: 1440px;
  margin: 0 auto;
  padding: 0 28px 64px;
}

.g-repo__head {
  margin-bottom: 18px;
  padding-top: 22px;
}

.g-repo__top {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 14px;
}

.g-repo__logo {
  display: grid;
  flex-shrink: 0;
  place-items: center;
  width: 44px;
  height: 44px;
  border: 1px solid var(--g-border);
  border-radius: 12px;
  background: var(--g-surface-2);
  color: var(--g-text-2);
}

.g-repo__titles {
  flex: 1;
  min-width: min(100%, 200px);
}

.g-repo__name {
  margin: 0;
  overflow: hidden;
  color: var(--g-text);
  font-size: 22px;
  font-weight: 600;
  line-height: 30px;
  letter-spacing: -0.02em;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.g-repo__meta {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px 14px;
  color: var(--g-text-2);
  font-size: 13px;
}

.g-repo__owner {
  color: var(--g-text-2);
}

.g-repo__owner:hover {
  color: var(--g-text);
}

.g-repo__chip {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 1px 7px;
  border-radius: 6px;
  background: var(--g-surface-2);
  color: var(--g-text);
  font:
    12px/20px var(--font-mono),
    monospace;
}

.g-repo__chip-icon {
  width: 13px;
  height: 13px;
}

.g-repo__actions {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
}

.g-repo__badge {
  display: inline-flex;
  border-radius: 4px;
}

.g-repo__badge:focus-visible {
  outline: 2px solid var(--g-focus);
  outline-offset: 2px;
}

.g-repo__tabs {
  margin-top: 16px;
}

.g-repo__warning {
  display: flex;
  align-items: flex-start;
  gap: 8px;
  margin: 0 0 16px;
  padding: 10px 14px;
  border: 1px solid var(--g-warn-line);
  border-radius: var(--g-radius);
  background: var(--g-warn-soft);
  color: var(--g-warn-text);
  font-size: 13px;
}

.g-repo__warning-icon {
  flex-shrink: 0;
  width: 16px;
  height: 16px;
  margin-top: 1px;
}

@media (max-width: 720px) {
  .g-repo {
    padding: 0 16px 48px;
  }
}
</style>
