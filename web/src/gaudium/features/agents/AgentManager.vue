<template>
  <div class="g-mgr">
    <PageHeader :title="$t('admin.settings.agents.agents')" :description="description">
      <template #actions>
        <GButton
          variant="primary"
          icon="plus"
          :text="$t('admin.settings.agents.add')"
          data-action="add"
          @click="openNew"
        />
      </template>
    </PageHeader>

    <GCard v-if="scope !== 'admin' && org" class="g-agents__require">
      <GCheckbox
        :model-value="org.require_org_agents"
        :label="requireTexts.label"
        :description="requireTexts.description"
        :disabled="isSavingOrg"
        data-field="require_org_agents"
        @update:model-value="saveRequireOrgAgents"
      />
    </GCard>

    <div v-if="scope === 'admin' && agents.length > 0" class="g-agents__strip" data-section="summary">
      <GMetric
        :label="$t('gaudium.agents.filter.online')"
        :value="counts.online"
        :support="$t('gaudium.agents.summary.of_total', { total: agents.length })"
        tone="ok"
      />
      <GMetric
        :label="$t('gaudium.agents.filter.stale')"
        :value="counts.stale"
        :support="$t('gaudium.agents.summary.stale')"
        :tone="counts.stale > 0 ? 'bad' : undefined"
      />
      <GMetric
        :label="$t('gaudium.agents.filter.never')"
        :value="counts.never"
        :support="$t('gaudium.agents.summary.never')"
      />
    </div>

    <GCard flush>
      <GEmptyState
        v-if="agents.length === 0 && !loading && !hasMore"
        icon="agent"
        :title="$t('admin.settings.agents.none')"
        :description="emptyText"
      >
        <template #action>
          <GButton
            variant="primary"
            icon="plus"
            :text="$t('admin.settings.agents.add')"
            data-action="add-first"
            @click="openNew"
          />
        </template>
      </GEmptyState>
      <template v-else>
        <div class="g-agents__filters">
          <GSegmented v-model="filter" :options="filterOptions" :label="$t('gaudium.agents.filter.label')" />
        </div>
        <GTable
          :columns="columns"
          :rows="shown"
          :row-key="(agent) => agent.id"
          :loading="loading"
          :has-more="hasMore && !formOpen"
          @load-more="nextPage"
        >
          <template #cell-name="{ row }">
            <div class="g-mgr__name" :data-contact="contactOf(row)">
              <span
                class="g-agents__dot"
                :class="`g-agents__dot--${contactOf(row)}`"
                role="img"
                :aria-label="contactText[contactOf(row)]"
                :title="contactText[contactOf(row)]"
              />
              <span class="g-mgr__strong" data-cell="name">{{ agentName(row) }}</span>
              <span class="g-mgr__muted g-mgr__mono-light">{{ `#${row.id}` }}</span>
              <GBadge v-if="row.no_schedule" :text="$t('disabled')" data-badge="disabled" />
              <GBadge
                v-if="scope === 'admin' && row.org_id !== -1"
                :text="`${$t('admin.settings.agents.org.badge')}: ${row.org_id}`"
                data-badge="org"
              />
            </div>
            <div v-if="labelsOf(row)" class="g-mgr__sub g-agents__labels" :title="labelsOf(row)">
              {{ labelsOf(row) }}
            </div>
          </template>
          <template #cell-platform="{ row }">
            <span class="g-agents__mono">{{ row.platform || $t('gaudium.ui.none') }}</span>
          </template>
          <template #cell-backend="{ row }">
            <span class="g-agents__mono">{{ row.backend || $t('gaudium.ui.none') }}</span>
          </template>
          <template #cell-capacity="{ row }">
            <span class="g-agents__mono" data-cell="capacity">{{
              row.capacity > 0 ? row.capacity : $t('gaudium.ui.none')
            }}</span>
          </template>
          <template #cell-version="{ row }">
            <span class="g-agents__mono g-agents__nowrap">{{ row.version || $t('gaudium.ui.none') }}</span>
          </template>
          <template #cell-last_contact="{ row }">
            <span
              class="g-agents__nowrap"
              :class="{ 'g-agents__stale': contactOf(row) === 'stale' }"
              data-cell="last_contact"
            >
              {{ row.last_contact ? date.timeAgo(row.last_contact * 1000) : $t('admin.settings.agents.never') }}
            </span>
          </template>
          <template #cell-actions="{ row }">
            <span class="g-mgr__actions">
              <GIconButton
                icon="edit"
                :label="$t('admin.settings.agents.edit_agent')"
                data-action="edit"
                @click="openEdit(row)"
              />
              <GIconButton
                icon="trash"
                danger
                :label="$t('admin.settings.agents.delete_agent')"
                data-action="delete"
                @click="pendingDelete = row"
              />
            </span>
          </template>
          <template #empty>
            <span class="g-mgr__muted">{{ $t('gaudium.agents.no_match') }}</span>
          </template>
        </GTable>
      </template>
    </GCard>

    <GDialog :open="formOpen" :title="dialogTitle" size="md" @update:open="closeForm">
      <AgentForm
        v-if="selected"
        :id="formId"
        v-model="selected"
        :just-created="justCreated"
        @save="save"
        @update:valid="filtersValid = $event"
      />
      <template #footer>
        <GButton :text="$t('cancel')" data-action="cancel" @click="closeForm" />
        <GButton
          type="submit"
          variant="primary"
          :form="formId"
          :loading="isSaving"
          :disabled="!filtersValid"
          :text="editing ? $t('admin.settings.agents.save') : $t('admin.settings.agents.add')"
          data-action="submit"
        />
      </template>
    </GDialog>

    <GConfirmDialog
      :open="pendingDelete !== undefined"
      :title="$t('gaudium.agents.delete_title', { name: pendingDelete ? agentName(pendingDelete) : '' })"
      :message="$t('admin.settings.agents.delete_confirm')"
      :confirm-text="$t('admin.settings.agents.delete_agent')"
      :loading="isDeleting"
      @update:open="pendingDelete = undefined"
      @confirm="remove"
    />
  </div>
</template>

<script lang="ts" setup>
import { computed, onBeforeUnmount, onMounted, ref, useId, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import { useRoute, useRouter } from 'vue-router';

import useApiClient from '~/compositions/useApiClient';
import { useAsyncAction } from '~/compositions/useAsyncAction';
import { useDate } from '~/compositions/useDate';
import useNotifications from '~/compositions/useNotifications';
import { usePagination } from '~/compositions/usePaginate';
import type { Agent, Org } from '~/lib/api/types';
import { deepClone } from '~/lib/utils';

import PageHeader from '../../layout/PageHeader.vue';
import GBadge from '../../ui/GBadge.vue';
import GButton from '../../ui/GButton.vue';
import GCard from '../../ui/GCard.vue';
import GConfirmDialog from '../../ui/GConfirmDialog.vue';
import GDialog from '../../ui/GDialog.vue';
import GEmptyState from '../../ui/GEmptyState.vue';
import GIconButton from '../../ui/GIconButton.vue';
import GMetric from '../../ui/GMetric.vue';
import GSegmented from '../../ui/GSegmented.vue';
import GTable from '../../ui/GTable.vue';
import GCheckbox from '../../ui/form/GCheckbox.vue';
import type { SegmentOption, TableColumn } from '../../ui/types';
import { agentApi } from './agent-api';
import type { AgentScope } from './agent-api';
import { agentContact, agentName } from './agent-status';
import type { AgentContact } from './agent-status';
import AgentForm from './AgentForm.vue';

// The agents of the server, an organization or the user's account (upstream AgentManager,
// AgentList, AgentForm and RequireOrgAgentsCheckbox with the AdminAgents, OrgAgents and UserAgents
// hosts): a table with name, platform, backend, capacity, version, reported labels and last
// contact, agents silent for more than 10 minutes marked, the form in a dialog (a new agent stays
// open after it is created, to show its token), a confirmation before deleting, and the same calls
// and toasts. `?agent=<id>` opens that agent, as upstream. The org and user scopes add the switch
// that keeps their pipelines on their own agents.
const props = defineProps<{
  scope: AgentScope;
  // The organization (org scope) or the user's personal organization (user scope).
  orgId?: number;
  description: string;
}>();

const emit = defineEmits<{
  // An agent was created, saved or deleted.
  changed: [];
}>();

// The organization behind the switch; loaded here when the host does not give it.
const org = defineModel<Org>('org');

const { t } = useI18n();
const apiClient = useApiClient();
const notifications = useNotifications();
const route = useRoute();
const router = useRouter();
const date = useDate();
const api = agentApi(apiClient, props);
const formId = useId();

const selected = ref<Partial<Agent>>();
const justCreated = ref(false);
const filtersValid = ref(true);
const formOpen = computed(() => selected.value !== undefined);
const editing = computed(() => Boolean(selected.value?.id));
const pendingDelete = ref<Agent>();
const filter = ref<'all' | AgentContact>('all');

// The time the contact marks are measured against, refreshed every 30 s.
const now = ref(Date.now());
let clock: number | undefined;
onMounted(() => {
  clock = window.setInterval(() => {
    now.value = Date.now();
  }, 30 * 1000);
});
onBeforeUnmount(() => window.clearInterval(clock));

const {
  data: agents,
  loading,
  hasMore,
  nextPage,
  resetPage,
} = usePagination(
  async (page: number) => api.list(page),
  () => !formOpen.value,
  {
    scrollElement: null,
  },
);

function contactOf(agent: Agent): AgentContact {
  return agentContact(agent, now.value);
}

const contactText = computed<Record<AgentContact, string>>(() => ({
  online: t('gaudium.agents.contact.online'),
  stale: t('gaudium.agents.contact.stale'),
  never: t('gaudium.agents.contact.never'),
}));

const emptyText = computed(() => {
  if (props.scope === 'org') return t('gaudium.agents.empty.org');
  if (props.scope === 'user') return t('gaudium.agents.empty.user');
  return t('gaudium.agents.empty.admin');
});

const counts = computed(() => {
  const result = { online: 0, stale: 0, never: 0 };
  for (const agent of agents.value) result[contactOf(agent)] += 1;
  return result;
});

const filterOptions = computed<SegmentOption[]>(() => [
  { value: 'all', label: t('gaudium.agents.filter.all'), count: agents.value.length },
  { value: 'online', label: t('gaudium.agents.filter.online'), count: counts.value.online },
  { value: 'stale', label: t('gaudium.agents.filter.stale'), count: counts.value.stale },
  { value: 'never', label: t('gaudium.agents.filter.never'), count: counts.value.never },
]);

const shown = computed(() =>
  filter.value === 'all' ? agents.value : agents.value.filter((agent) => contactOf(agent) === filter.value),
);

const columns = computed<TableColumn[]>(() => [
  { key: 'name', label: t('gaudium.agents.columns.agent') },
  { key: 'platform', label: t('admin.settings.agents.platform.platform') },
  { key: 'backend', label: t('admin.settings.agents.backend.backend') },
  { key: 'capacity', label: t('admin.settings.agents.capacity.capacity') },
  { key: 'version', label: t('admin.settings.agents.version') },
  { key: 'last_contact', label: t('admin.settings.agents.last_contact.last_contact') },
  { key: 'actions', label: '', align: 'right', width: '88px' },
]);

function labelsOf(agent: Agent): string {
  return Object.entries(agent.custom_labels ?? {})
    .map(([key, value]) => `${key}=${value}`)
    .join(', ');
}

const dialogTitle = computed(() => {
  if (!editing.value) return t('admin.settings.agents.add');
  return t('gaudium.agents.edit_title', { name: agentName(selected.value as Agent) });
});

function openNew() {
  justCreated.value = false;
  filtersValid.value = true;
  selected.value = { name: '' };
}

function openEdit(agent: Agent) {
  justCreated.value = false;
  filtersValid.value = true;
  selected.value = deepClone(agent);
}

function closeForm() {
  selected.value = undefined;
  justCreated.value = false;
}

const { doSubmit: save, isLoading: isSaving } = useAsyncAction(async () => {
  if (!selected.value) return;
  if (editing.value) {
    await api.update(selected.value as Agent);
    notifications.notify({ title: t('admin.settings.agents.saved'), type: 'success' });
    closeForm();
  } else {
    // The form stays open on the new agent, whose token the admin copies now.
    selected.value = await api.create(selected.value);
    justCreated.value = true;
    notifications.notify({ title: t('admin.settings.agents.created'), type: 'success' });
  }
  emit('changed');
  await resetPage();
});

const { doSubmit: remove, isLoading: isDeleting } = useAsyncAction(async () => {
  if (!pendingDelete.value) return;
  await api.remove(pendingDelete.value);
  notifications.notify({ title: t('admin.settings.agents.deleted'), type: 'success' });
  pendingDelete.value = undefined;
  emit('changed');
  await resetPage();
});

// The switch "run pipelines only on these agents" (upstream RequireOrgAgentsCheckbox).
const requireTexts = computed(() =>
  props.scope === 'org'
    ? {
        label: t('org.settings.agents.require_org_agents.require'),
        description: t('org.settings.agents.require_org_agents.desc'),
        saved: t('org.settings.agents.require_org_agents.saved'),
      }
    : {
        label: t('user.settings.agents.require_user_agents.require'),
        description: t('user.settings.agents.require_user_agents.desc'),
        saved: t('user.settings.agents.require_user_agents.saved'),
      },
);

onMounted(async () => {
  if (props.scope !== 'admin' && !org.value && props.orgId !== undefined) {
    org.value = await apiClient.getOrg(props.orgId);
  }
});

const { doSubmit: saveRequireOrgAgents, isLoading: isSavingOrg } = useAsyncAction(async (value: boolean) => {
  if (!org.value) return;
  org.value = await apiClient.updateOrg(org.value.id, { require_org_agents: value });
  notifications.notify({ title: requireTexts.value.saved, type: 'success' });
});

// A link to ?agent=<id> (the agent of a workflow) opens that agent, looking page by page.
onMounted(async () => {
  const agentId = Number(route.query.agent);
  if (!agentId) return;
  for (let page = 1; ; page++) {
    const list = await api.list(page);
    // The user opened another agent, or the add form, meanwhile: keep that.
    if (selected.value) return;
    if (!list?.length) return;
    const agent = list.find((a) => a.id === agentId);
    if (agent) {
      openEdit(agent);
      return;
    }
  }
});

// The open agent stays in the URL, so a reload opens it again; back on the list it leaves.
watch(
  () => selected.value?.id,
  async (id) => {
    const agentId = id?.toString();
    if (route.query.agent === agentId) return;
    const query = { ...route.query };
    if (agentId) {
      query.agent = agentId;
    } else {
      delete query.agent;
    }
    await router.replace({ query });
  },
);
</script>

<style src="../manager.css" scoped></style>

<style scoped>
.g-agents__require {
  padding: 14px 18px;
}

.g-agents__strip {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  border: 1px solid var(--g-border);
  border-radius: var(--g-radius-lg);
  background: var(--g-surface);
  box-shadow: var(--g-shadow-sm);
  overflow: hidden;
}

.g-agents__strip > * + * {
  border-left: 1px solid var(--g-border);
}

.g-agents__filters {
  padding: 12px 16px;
  border-bottom: 1px solid var(--g-border);
}

.g-agents__dot {
  flex-shrink: 0;
  width: 8px;
  height: 8px;
  border-radius: 50%;
}

.g-agents__dot--online {
  background: var(--g-ok);
  box-shadow: 0 0 0 3px var(--g-ok-soft);
}

.g-agents__dot--stale {
  background: var(--g-bad);
}

.g-agents__dot--never {
  background: var(--g-idle);
}

.g-agents__mono {
  color: var(--g-text-2);
  font:
    13px/20px var(--font-mono),
    monospace;
}

.g-mgr__mono-light {
  font:
    12px/18px var(--font-mono),
    monospace;
}

.g-agents__nowrap {
  white-space: nowrap;
}

.g-agents__stale {
  color: var(--g-bad-text);
  font-weight: 500;
}

.g-agents__labels {
  max-width: 320px;
  overflow: hidden;
  font-family: var(--font-mono), monospace;
  white-space: nowrap;
  text-overflow: ellipsis;
}

@media (max-width: 720px) {
  .g-agents__strip {
    grid-template-columns: minmax(0, 1fr);
  }

  .g-agents__strip > * + * {
    border-top: 1px solid var(--g-border);
    border-left: 0;
  }
}
</style>
