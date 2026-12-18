<template>
  <div class="g-rs">
    <PageHeader :title="$t('repo.settings.badge.badge')" :description="$t('gaudium.repo_settings.badge.description')" />

    <GCard>
      <div class="g-rs__stack">
        <div class="g-badge-prev">
          <a :href="badgeUrl" target="_blank" rel="noopener noreferrer" class="g-badge-prev__link" data-field="preview">
            <img :src="badgeUrl" :alt="$t('gaudium.repo.badge')" />
          </a>
          <span class="g-rs__help">{{
            $t('gaudium.repo_settings.badge.preview', { branch: branch || repo.default_branch })
          }}</span>
        </div>

        <div class="g-rs__pair g-rs__pair--even">
          <div class="g-badge-field">
            <span class="g-badge-field__label" aria-hidden="true">{{ $t('repo.settings.badge.type') }}</span>
            <GSegmented
              v-model="badgeType"
              :options="syntaxOptions"
              :label="$t('repo.settings.badge.type')"
              data-field="syntax"
            />
          </div>
          <GField :label="$t('repo.settings.badge.branch')">
            <GSelect v-model="branch" :options="branches" data-field="branch" />
          </GField>
        </div>

        <GCheckboxGroup
          :model-value="events"
          :options="eventOptions"
          :label="$t('repo.settings.badge.events')"
          :disabled="isPushLocked"
          wide
          data-field="events"
          @update:model-value="setEvents"
        />

        <div class="g-rs__pair g-rs__pair--even">
          <GField :label="$t('repo.settings.badge.workflow')">
            <GTextInput
              v-model="workflow"
              mono
              :placeholder="$t('repo.settings.badge.workflow')"
              data-field="workflow"
            />
          </GField>
          <GField :label="$t('repo.settings.badge.step')" :help="$t('gaudium.repo_settings.badge.step_help')">
            <GTextInput v-model="step" mono :placeholder="$t('repo.settings.badge.step')" data-field="step" />
          </GField>
        </div>

        <GCodeBlock
          :code="badgeContent"
          :label="$t('gaudium.repo_settings.badge.code')"
          :title="$t('gaudium.repo_settings.badge.code')"
          language="text"
          :numbered="false"
        />
      </div>
    </GCard>
  </div>
</template>

<script lang="ts" setup>
import { useStorage } from '@vueuse/core';
import { computed, onMounted, ref, watch } from 'vue';
import { useI18n } from 'vue-i18n';

import type { CheckboxOption, SelectOption } from '~/components/form/form.types';
import useApiClient from '~/compositions/useApiClient';
import useConfig from '~/compositions/useConfig';
import { requiredInject } from '~/compositions/useInjectProvide';
import { usePaginate } from '~/compositions/usePaginate';
import { useWPTitle } from '~/compositions/useWPTitle';
import { WebhookEvents } from '~/lib/api/types';

import PageHeader from '../../layout/PageHeader.vue';
import GCard from '../../ui/GCard.vue';
import GCodeBlock from '../../ui/GCodeBlock.vue';
import GSegmented from '../../ui/GSegmented.vue';
import GCheckboxGroup from '../../ui/form/GCheckboxGroup.vue';
import GField from '../../ui/form/GField.vue';
import GSelect from '../../ui/form/GSelect.vue';
import GTextInput from '../../ui/form/GTextInput.vue';
import type { SegmentOption } from '../../ui/types';

// The status badge (upstream Badge.vue): pick the syntax (remembered in the browser, as upstream),
// the branch, the events, a workflow and a step, and copy the snippet. Nothing is saved.
const repo = requiredInject('repo');
const apiClient = useApiClient();
const { rootPath } = useConfig();
const { t } = useI18n();

const badgeType = useStorage('woodpecker:last-badge-type', 'markdown');
const branches = ref<SelectOption[]>([]);
const branch = ref('');
const events = ref<string[]>([WebhookEvents.Push]);
const workflow = ref('');
const step = ref('');

// The default branch first, as "" (the badge's own default); then every other branch.
async function loadBranches() {
  const defaultBranch = repo.value.default_branch;
  const all = await usePaginate(async (page) => apiClient.getRepoBranches(repo.value.id, { page }));
  branches.value = [
    { value: '', text: defaultBranch },
    ...all.filter((b) => b !== defaultBranch).map((b) => ({ value: b, text: b })),
  ];
}

onMounted(loadBranches);
watch(repo, loadBranches);

const baseUrl = `${window.location.protocol}//${window.location.hostname}${
  window.location.port ? `:${window.location.port}` : ''
}`;

const badgeUrl = computed(() => {
  const params: string[] = [];
  if (branch.value !== '') {
    params.push(`branch=${encodeURIComponent(branch.value)}`);
  }
  // Push alone is the server's default, so it needs no parameter.
  if (events.value.length > 0 && (events.value.length !== 1 || events.value[0] !== WebhookEvents.Push)) {
    params.push(`events=${encodeURIComponent(events.value.join(','))}`);
  }
  if (workflow.value.trim().length > 0) {
    params.push(`workflow=${encodeURIComponent(workflow.value.trim())}`);
    if (step.value.trim().length > 0) {
      params.push(`step=${encodeURIComponent(step.value.trim())}`);
    }
  }
  return `${rootPath}/api/badges/${repo.value.id}/status.svg${params.length > 0 ? `?${params.join('&')}` : ''}`;
});

const repoUrl = computed(
  () =>
    `${rootPath}/repos/${repo.value.id}${branch.value !== '' ? `/branches/${encodeURIComponent(branch.value)}` : ''}`,
);

// The same snippets as upstream, character for character.
const badgeContent = computed(() => {
  if (badgeType.value === 'url') {
    return `${baseUrl}${badgeUrl.value}`;
  }
  if (badgeType.value === 'html') {
    return `<a href="${baseUrl}${repoUrl.value}" target="_blank">\n  <img src="${baseUrl}${badgeUrl.value.replace('&', '&amp;')}" alt="status-badge" />\n</a>`;
  }
  return `[![status-badge](${baseUrl}${badgeUrl.value})](${baseUrl}${repoUrl.value})`;
});

const syntaxOptions: SegmentOption[] = [
  { value: 'url', label: t('repo.settings.badge.type_url') },
  { value: 'markdown', label: t('repo.settings.badge.type_markdown') },
  { value: 'html', label: t('repo.settings.badge.type_html') },
];

const eventOptions: CheckboxOption[] = [
  { value: WebhookEvents.Push, text: t('repo.pipeline.event.push'), description: t('default') },
  { value: WebhookEvents.Tag, text: t('repo.pipeline.event.tag') },
  { value: WebhookEvents.Release, text: t('repo.pipeline.event.release') },
  { value: WebhookEvents.PullRequest, text: t('repo.pipeline.event.pr') },
  { value: WebhookEvents.PullRequestClosed, text: t('repo.pipeline.event.pr_closed') },
  { value: WebhookEvents.PullRequestMetadata, text: t('repo.pipeline.event.pr_metadata') },
  { value: WebhookEvents.Deploy, text: t('repo.pipeline.event.deploy') },
  { value: WebhookEvents.Cron, text: t('repo.pipeline.event.cron') },
  { value: WebhookEvents.Manual, text: t('repo.pipeline.event.manual') },
];

// With nothing left, the badge goes back to push.
function setEvents(value: string[]) {
  events.value = value.length === 0 ? [WebhookEvents.Push] : value;
}

// Push alone is locked: unchecking it would leave no event.
function isPushLocked(option: CheckboxOption): boolean {
  return option.value === WebhookEvents.Push && events.value.length === 1 && events.value[0] === WebhookEvents.Push;
}

useWPTitle(computed(() => [t('repo.settings.badge.badge'), repo.value.full_name]));
</script>

<style src="./repo-settings.css" scoped></style>

<style scoped>
.g-badge-prev {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 12px;
}

.g-badge-prev__link {
  display: inline-flex;
  border-radius: 4px;
}

.g-badge-prev__link:focus-visible {
  outline: 2px solid var(--g-focus);
  outline-offset: 2px;
}

.g-badge-field {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.g-badge-field__label {
  color: var(--g-text);
  font-weight: 500;
}

.g-rs__pair--even {
  grid-template-columns: repeat(2, minmax(0, 1fr));
}

@media (max-width: 720px) {
  .g-rs__pair--even {
    grid-template-columns: minmax(0, 1fr);
  }
}
</style>
