<template>
  <div class="g-add">
    <PageHeader :title="$t('repo.add')" :description="$t('gaudium.repo_add.description')">
      <template #actions>
        <GButton :text="$t('back')" variant="ghost" icon="back" @click="goBack" />
        <GButton :text="$t('gaudium.home.refresh')" :loading="isRefreshing" @click="refreshRepositories" />
      </template>
    </PageHeader>

    <GCard flush>
      <template #header>
        <GSearchInput v-model="search" class="g-add__search" :label="$t('gaudium.repo_add.search')" />
      </template>

      <p v-if="loading" class="g-add__note" role="status">{{ $t('gaudium.ui.loading') }}</p>
      <p v-else-if="repos !== undefined && repos.length > 0 && searchedRepos?.length === 0" class="g-add__note">
        {{ $t('no_search_results') }}
      </p>
      <ul v-else class="g-add__list">
        <li
          v-for="repo in searchedRepos"
          :key="repo.forge_remote_id"
          class="g-add__row"
          :class="{ 'g-add__row--conflict': repo.has_forge_name_conflict }"
        >
          <Icon name="repo" class="g-add__icon" />
          <div class="g-add__main">
            <div class="g-add__names">
              <router-link
                v-if="repo.id"
                :to="{ name: 'repo', params: { repoId: repo.id } }"
                class="g-add__name g-add__link"
              >
                {{ repo.name }}
              </router-link>
              <span v-else class="g-add__name">{{ repo.name }}</span>
              <span class="g-add__owner">{{ repo.owner }}</span>
              <GBadge
                v-if="!repo.has_forge_name_conflict && !repo.has_no_forge_repo && !repo.active && repo.id"
                :text="$t('repo.enable.disabled')"
              />
            </div>
            <template v-if="repo.has_forge_name_conflict">
              <p class="g-add__conflict-labels">
                {{ `${$t('repo.enable.new_forge_repo')} · ${$t('repo.enable.stale_wp_repo')}` }}
              </p>
              <p class="g-add__conflict">{{ $t('repo.enable.conflict_desc') }}</p>
            </template>
          </div>

          <div class="g-add__state">
            <template v-if="repo.has_forge_name_conflict">
              <GButton :text="$t('repo.enable.conflict')" :title="$t('repo.enable.conflict_desc')" disabled />
              <GButton
                :text="$t('repo.settings.actions.actions')"
                icon="toolbox"
                :to="{ name: 'repo-settings-actions', params: { repoId: repo.id } }"
              />
            </template>
            <GBadge v-else-if="repo.has_no_forge_repo" tone="bad" :text="$t('repo.enable.forge_repo_missing')" />
            <GButton
              v-else-if="repo.active"
              :text="$t('repo.enable.enabled')"
              icon="status-success"
              :to="{ name: 'repo', params: { repoId: repo.id } }"
            />
            <GButton
              v-else
              :text="$t('repo.enable.enable')"
              variant="primary"
              :loading="isActivatingRepo && repoToActivate?.forge_remote_id === repo.forge_remote_id"
              @click="activateRepo(repo)"
            />
          </div>
        </li>
      </ul>
    </GCard>
  </div>
</template>

<script lang="ts" setup>
import { computed, onMounted, ref } from 'vue';
import { useI18n } from 'vue-i18n';
import { useRouter } from 'vue-router';

import Icon from '~/components/atomic/Icon.vue';
import useApiClient from '~/compositions/useApiClient';
import { useAsyncAction } from '~/compositions/useAsyncAction';
import useNotifications from '~/compositions/useNotifications';
import { useRepoSearch } from '~/compositions/useRepoSearch';
import { useRouteBack } from '~/compositions/useRouteBack';
import { useWPTitle } from '~/compositions/useWPTitle';
import type { Repo } from '~/lib/api/types';

import PageHeader from '../../layout/PageHeader.vue';
import GBadge from '../../ui/GBadge.vue';
import GButton from '../../ui/GButton.vue';
import GCard from '../../ui/GCard.vue';
import GSearchInput from '../../ui/GSearchInput.vue';

// Add repository (upstream views/RepoAdd.vue): every forge repository of the user, with the state
// the upstream screen shows and the action to enable it. "Refresh from forge" is the call of the
// home.
const router = useRouter();
const apiClient = useApiClient();
const notifications = useNotifications();
const { t } = useI18n();

const repos = ref<Repo[]>();
const repoToActivate = ref<Repo>();
const search = ref('');
const loading = ref(false);

const { searchedRepos } = useRepoSearch(repos, search);

async function loadRepos() {
  loading.value = true;
  repos.value = await apiClient.getRepoList({ all: true });
  loading.value = false;
}

onMounted(loadRepos);

const { doSubmit: refreshRepositories, isLoading: isRefreshing } = useAsyncAction(async () => {
  await apiClient.refreshRepoList();
  await loadRepos();
});

const { doSubmit: activateRepo, isLoading: isActivatingRepo } = useAsyncAction(async (repo: Repo) => {
  repoToActivate.value = repo;
  const activated = await apiClient.activateRepo(repo.forge_remote_id);
  notifications.notify({ title: t('repo.enable.success'), type: 'success' });
  repoToActivate.value = undefined;
  await router.push({ name: 'repo', params: { repoId: activated.id } });
});

const goBack = useRouteBack({ name: 'repos' });

useWPTitle(computed(() => [t('repo.add')]));
</script>

<style scoped>
.g-add {
  width: 100%;
  max-width: 880px;
  margin: 0 auto;
  padding: 28px 28px 48px;
}

.g-add__search {
  flex: 1;
}

.g-add__note {
  margin: 0;
  padding: 20px;
  color: var(--g-text-3);
}

.g-add__list {
  margin: 0;
  padding: 0;
  list-style: none;
}

.g-add__row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 12px;
  padding: 14px 20px;
  border-top: 1px solid var(--g-border);
}

/* Marked by a bar instead of a tinted background, so the text stays on the tested surface. */
.g-add__row--conflict {
  box-shadow: inset 3px 0 0 var(--g-warn);
}

.g-add__icon {
  flex-shrink: 0;
  width: 18px;
  height: 18px;
  color: var(--g-text-3);
}

.g-add__main {
  flex: 1;
  min-width: min(100%, 200px);
}

.g-add__names {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
}

.g-add__name {
  color: var(--g-text);
  font-weight: 500;
}

.g-add__link:hover {
  text-decoration: underline;
}

.g-add__link:focus-visible {
  border-radius: 4px;
  outline: 2px solid var(--g-focus);
  outline-offset: 2px;
}

.g-add__owner {
  color: var(--g-text-3);
  font-size: 13px;
}

.g-add__conflict-labels {
  margin: 4px 0 0;
  color: var(--g-warn-text);
  font-size: 12px;
}

.g-add__conflict {
  margin: 4px 0 0;
  color: var(--g-text-2);
  font-size: 13px;
}

.g-add__state {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
  margin-left: auto;
}

@media (width <= 640px) {
  .g-add {
    padding: 20px 16px 40px;
  }
}
</style>
