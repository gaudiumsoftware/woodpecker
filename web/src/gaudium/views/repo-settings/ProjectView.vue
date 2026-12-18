<template>
  <form v-if="settings" class="g-rs" @submit.prevent="save">
    <PageHeader :title="$t('repo.settings.general.project')" />

    <GCard :title="$t('repo.settings.general.general')">
      <template #actions>
        <DocsLink :topic="$t('repo.settings.general.general')" url="docs/usage/project-settings" />
      </template>
      <div class="g-rs__stack">
        <GCheckbox
          v-model="settings.allow_pr"
          :label="$t('repo.settings.general.allow_pr.allow')"
          :description="$t('repo.settings.general.allow_pr.desc')"
          data-field="allow_pr"
        />
        <GCheckbox
          v-model="settings.allow_deploy"
          :label="$t('repo.settings.general.allow_deploy.allow')"
          :description="$t('repo.settings.general.allow_deploy.desc')"
          data-field="allow_deploy"
        />
      </div>
    </GCard>

    <GCard :title="$t('require_approval.require_approval_for')" :description="$t('require_approval.desc')">
      <div class="g-rs__stack">
        <GRadioCards
          v-model="settings.require_approval"
          :options="approvalOptions"
          :label="$t('require_approval.require_approval_for')"
          data-field="require_approval"
        />
        <GField
          v-if="settings.require_approval !== RepoRequireApproval.None"
          :label="$t('require_approval.allowed_users.allowed_users')"
          :help="$t('require_approval.allowed_users.desc')"
          data-field="approval_allowed_users"
        >
          <template #default="{ id }">
            <GListEditor
              :id="id"
              ref="allowedUsersEditor"
              v-model="settings.approval_allowed_users"
              :label="$t('require_approval.allowed_users.allowed_users')"
              :placeholder="$t('username')"
            />
          </template>
        </GField>
      </div>
    </GCard>

    <GCard
      :title="$t('repo.settings.general.trusted.trusted')"
      :description="user?.admin ? $t('gaudium.repo_settings.trusted_admin') : undefined"
    >
      <template v-if="user?.admin" #actions>
        <GBadge tone="warn" :text="$t('gaudium.repo_settings.admin_only')" />
        <DocsLink :topic="$t('repo.settings.general.trusted.trusted')" url="docs/usage/project-settings" />
      </template>
      <div class="g-rs__stack">
        <div v-if="user?.admin" class="g-rs__stack g-rs__stack--tight" data-field="trusted">
          <GCheckbox
            v-model="settings.trusted.network"
            :label="$t('repo.settings.general.trusted.network.network')"
            :description="$t('repo.settings.general.trusted.network.desc')"
          />
          <GCheckbox
            v-model="settings.trusted.volumes"
            :label="$t('repo.settings.general.trusted.volumes.volumes')"
            :description="$t('repo.settings.general.trusted.volumes.desc')"
          />
          <GCheckbox
            v-model="settings.trusted.security"
            :label="$t('repo.settings.general.trusted.security.security')"
            :description="$t('repo.settings.general.trusted.security.desc')"
          />
        </div>
        <GField
          :label="$t('repo.settings.general.netrc_only_trusted.netrc_only_trusted')"
          :help="$t('repo.settings.general.netrc_only_trusted.desc')"
          docs-url="docs/usage/project-settings#custom-trusted-clone-plugins"
          data-field="netrc_trusted"
        >
          <template #default="{ id }">
            <GListEditor
              :id="id"
              ref="netrcTrustedEditor"
              v-model="settings.netrc_trusted"
              :label="$t('repo.settings.general.netrc_only_trusted.netrc_only_trusted')"
              :placeholder="$t('repo.settings.general.netrc_only_trusted.placeholder')"
            />
          </template>
        </GField>
      </div>
    </GCard>

    <GCard :title="$t('repo.visibility.visibility')">
      <template #actions>
        <DocsLink :topic="$t('repo.visibility.visibility')" url="docs/usage/project-settings#project-visibility" />
      </template>
      <div class="g-rs__stack">
        <GCheckbox
          v-model="settings.visibility_sync"
          :label="$t('repo.visibility.sync.sync')"
          :description="$t('repo.visibility.sync.desc')"
          data-field="visibility_sync"
        />
        <GRadioCards
          v-model="settings.visibility"
          :options="visibilityOptions"
          :label="$t('repo.visibility.visibility')"
          :disabled="settings.visibility_sync"
          data-field="visibility"
        />
      </div>
    </GCard>

    <GCard :title="$t('gaudium.repo_settings.execution')">
      <div class="g-rs__stack">
        <div class="g-rs__pair">
          <GField :label="$t('repo.settings.general.timeout.timeout')" docs-url="docs/usage/project-settings#timeout">
            <GNumberInput
              v-model="settings.timeout"
              class="g-rs__timeout"
              :placeholder="$t('repo.settings.general.timeout.timeout')"
              :suffix="$t('repo.settings.general.timeout.minutes')"
              data-field="timeout"
            />
          </GField>
          <GField
            :label="$t('repo.settings.general.pipeline_path.path')"
            docs-url="docs/usage/project-settings#pipeline-path"
          >
            <template #default="{ id }">
              <GTextInput
                :id="id"
                v-model="settings.config_file"
                mono
                :placeholder="$t('repo.settings.general.pipeline_path.by_default', { paths: defaultPaths })"
                :aria-describedby="`${id}-path-help`"
                data-field="config_file"
              />
              <p :id="`${id}-path-help`" class="g-rs__help">
                <i18n-t keypath="repo.settings.general.pipeline_path.desc" scope="global">
                  <code class="g-rs__code">{{ $t('repo.settings.general.pipeline_path.desc_path_example') }}</code>
                  <code class="g-rs__code">{{ FOLDER_END }}</code>
                </i18n-t>
              </p>
            </template>
          </GField>
        </div>
        <GCheckboxGroup
          v-model="settings.cancel_previous_pipeline_events"
          :options="cancelOptions"
          :label="$t('repo.settings.general.cancel_prev.cancel')"
          :help="$t('repo.settings.general.cancel_prev.desc')"
          docs-url="docs/usage/project-settings#cancel-previous-pipelines"
          data-field="cancel_previous_pipeline_events"
        />
      </div>
    </GCard>

    <div class="g-rs__savebar" :class="{ 'g-rs__savebar--dirty': dirty }">
      <span v-if="dirty" class="g-rs__unsaved" role="status">{{ $t('gaudium.repo_settings.unsaved') }}</span>
      <span class="g-rs__spacer" />
      <GButton v-if="dirty" :text="$t('gaudium.repo_settings.discard')" data-action="discard" @click="reset" />
      <GButton
        type="submit"
        variant="primary"
        :loading="isSaving"
        :text="$t('repo.settings.general.save')"
        data-action="save"
      />
    </div>
  </form>
</template>

<script lang="ts" setup>
import { computed, ref, useTemplateRef } from 'vue';
import { useI18n } from 'vue-i18n';

import DocsLink from '~/components/atomic/DocsLink.vue';
import type { CheckboxOption, RadioOption } from '~/components/form/form.types';
import useApiClient from '~/compositions/useApiClient';
import { useAsyncAction } from '~/compositions/useAsyncAction';
import useAuthentication from '~/compositions/useAuthentication';
import useConfig from '~/compositions/useConfig';
import { requiredInject } from '~/compositions/useInjectProvide';
import useNotifications from '~/compositions/useNotifications';
import { useWPTitle } from '~/compositions/useWPTitle';
import { RepoRequireApproval, RepoVisibility, WebhookEvents } from '~/lib/api/types';
import type { RepoSettings } from '~/lib/api/types';
import { useRepoStore } from '~/store/repos';

import PageHeader from '../../layout/PageHeader.vue';
import GBadge from '../../ui/GBadge.vue';
import GButton from '../../ui/GButton.vue';
import GCard from '../../ui/GCard.vue';
import GCheckbox from '../../ui/form/GCheckbox.vue';
import GCheckboxGroup from '../../ui/form/GCheckboxGroup.vue';
import GField from '../../ui/form/GField.vue';
import GListEditor from '../../ui/form/GListEditor.vue';
import GNumberInput from '../../ui/form/GNumberInput.vue';
import GRadioCards from '../../ui/form/GRadioCards.vue';
import GTextInput from '../../ui/form/GTextInput.vue';

// The project settings (upstream General.vue): every field filled from the repository, sent in
// one PATCH, then the repository reloaded and the upstream toast. The container privileges only
// show to server admins, as upstream. A bar at the end says when there are unsaved changes.
const repo = requiredInject('repo');
const apiClient = useApiClient();
const notifications = useNotifications();
const { user } = useAuthentication();
const repoStore = useRepoStore();
const { t } = useI18n();
const defaultPaths = useConfig().defaultConfigPaths.join(' ➔ ');
// The character a folder path ends with, shown as code in the help of the pipeline path.
const FOLDER_END = '/';

const settings = ref<RepoSettings>();
const saved = ref('');

const netrcTrustedEditor = useTemplateRef<InstanceType<typeof GListEditor>>('netrcTrustedEditor');
const allowedUsersEditor = useTemplateRef<InstanceType<typeof GListEditor>>('allowedUsersEditor');

function fromRepo(): RepoSettings {
  return {
    config_file: repo.value.config_file,
    timeout: repo.value.timeout,
    visibility: repo.value.visibility,
    visibility_sync: repo.value.visibility_sync,
    require_approval: repo.value.require_approval,
    trusted: { ...repo.value.trusted },
    approval_allowed_users: [...(repo.value.approval_allowed_users ?? [])],
    allow_pr: repo.value.allow_pr,
    allow_deploy: repo.value.allow_deploy,
    cancel_previous_pipeline_events: [...(repo.value.cancel_previous_pipeline_events ?? [])],
    netrc_trusted: [...(repo.value.netrc_trusted ?? [])],
  };
}

function reset() {
  settings.value = fromRepo();
  saved.value = JSON.stringify(settings.value);
}
reset();

const dirty = computed(() => JSON.stringify(settings.value) !== saved.value);

const { doSubmit: save, isLoading: isSaving } = useAsyncAction(async () => {
  if (!settings.value) return;
  // Entries typed but not confirmed with Enter or + are saved too.
  netrcTrustedEditor.value?.commitPendingItem();
  allowedUsersEditor.value?.commitPendingItem();

  await apiClient.updateRepo(repo.value.id, settings.value);
  await repoStore.loadRepo(repo.value.id);
  reset();
  notifications.notify({ title: t('repo.settings.general.success'), type: 'success' });
});

const approvalOptions: RadioOption[] = [
  { value: RepoRequireApproval.None, text: t('require_approval.none'), description: t('require_approval.none_desc') },
  { value: RepoRequireApproval.Forks, text: t('require_approval.forks') },
  { value: RepoRequireApproval.PullRequests, text: t('require_approval.pull_requests') },
  { value: RepoRequireApproval.AllEvents, text: t('require_approval.all_events') },
];

const visibilityOptions: RadioOption[] = [
  {
    value: RepoVisibility.Public,
    text: t('repo.visibility.public.public'),
    description: t('repo.visibility.public.desc'),
  },
  {
    value: RepoVisibility.Internal,
    text: t('repo.visibility.internal.internal'),
    description: t('repo.visibility.internal.desc'),
  },
  {
    value: RepoVisibility.Private,
    text: t('repo.visibility.private.private'),
    description: t('repo.visibility.private.desc'),
  },
];

const cancelOptions: CheckboxOption[] = [
  { value: WebhookEvents.Push, text: t('repo.pipeline.event.push') },
  { value: WebhookEvents.Tag, text: t('repo.pipeline.event.tag') },
  { value: WebhookEvents.PullRequest, text: t('repo.pipeline.event.pr') },
  { value: WebhookEvents.Deploy, text: t('repo.pipeline.event.deploy') },
];

useWPTitle(computed(() => [t('repo.settings.general.project'), repo.value.full_name]));
</script>

<style src="./repo-settings.css" scoped></style>
