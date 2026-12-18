<template>
  <div class="g-admin">
    <PageHeader :title="$t('admin.settings.queue.queue')" :description="$t('admin.settings.queue.desc')">
      <template v-if="info" #actions>
        <GBadge
          v-if="info.paused"
          tone="bad"
          icon="pause"
          :text="$t('gaudium.admin.queue.state_paused')"
          data-badge="state"
        />
        <GBadge v-else tone="accent" icon="play" :text="$t('gaudium.admin.queue.state_running')" data-badge="state" />
        <GButton
          v-if="info.paused"
          icon="play"
          :text="$t('admin.settings.queue.resume')"
          data-action="resume"
          @click="resume"
        />
        <GButton v-else icon="pause" :text="$t('admin.settings.queue.pause')" data-action="pause" @click="pause" />
      </template>
    </PageHeader>

    <GNote v-if="info?.paused" :text="$t('gaudium.admin.queue.paused_note')" data-note="paused" />

    <section v-if="stats" class="g-queue__stats" data-section="stats">
      <div class="g-queue__head">
        <b class="g-queue__completed" data-stat="completed">{{ number(stats.completed_count) }}</b>
        <span class="g-queue__muted">{{ $t('gaudium.admin.queue.completed') }}</span>
        <span class="g-queue__spacer" />
        <span class="g-queue__muted">{{ $t('gaudium.admin.queue.refresh') }}</span>
      </div>
      <div v-if="slotTotal > 0" class="g-queue__bar" role="img" :aria-label="barLabel" data-bar>
        <i
          v-for="segment in segments.filter((s) => s.value > 0)"
          :key="segment.key"
          :class="`g-queue__seg--${segment.key}`"
          :style="{ flex: segment.value }"
          :title="`${segment.label}: ${segment.value}`"
        />
      </div>
      <div class="g-queue__legend">
        <div v-for="segment in segments" :key="segment.key" :data-stat="segment.key">
          <span class="g-queue__swatch" :class="`g-queue__seg--${segment.key}`" />
          <span>{{ segment.label }}</span>
          <b class="g-queue__value">{{ segment.value }}</b>
        </div>
      </div>
    </section>

    <div v-if="info" class="g-queue__grid">
      <GCard flush :title="$t('admin.settings.queue.tasks')">
        <template #actions>
          <span class="g-queue__muted">{{ $t('gaudium.admin.queue.tasks_now', { count: tasks.length }) }}</span>
        </template>
        <GTable :columns="columns" :rows="tasks" :row-key="(task) => task.id">
          <template #cell-status="{ row }">
            <span
              class="g-queue__status"
              :class="`g-queue__status--${row.status}`"
              role="img"
              :aria-label="statusText[row.status]"
              :title="statusText[row.status]"
            >
              <Icon :name="statusIcon[row.status]" />
            </span>
          </template>
          <template #cell-workflow="{ row }">
            <span class="g-admin__strong" data-cell="workflow">{{ row.name }}</span>
            <div class="g-queue__sub">
              <span v-if="row.labels.repo" data-cell="repo">{{ row.labels.repo }}</span>
              <router-link
                v-if="row.pipeline_number"
                class="g-queue__link"
                :to="{
                  name: 'repo-pipeline',
                  params: { repoId: row.repo_id, pipelineId: row.pipeline_number, stepId: row.pid },
                }"
                :aria-label="`${$t('repo.pipeline.view')} #${row.pipeline_number}`"
                data-cell="pipeline"
              >
                {{ `#${row.pipeline_number}` }}
              </router-link>
              <span
                v-for="[key, value] in otherLabels(row.labels)"
                :key="key"
                class="g-queue__label"
                data-cell="label"
                v-text="`${key}: ${value}`"
              />
            </div>
          </template>
          <template #cell-state="{ row }">
            <span class="g-queue__state" data-cell="state">{{ stateText(row) }}</span>
          </template>
          <template #cell-agent="{ row }">
            <span class="g-admin__mono g-queue__state" data-cell="agent">{{
              row.agent_name || $t('gaudium.ui.none')
            }}</span>
          </template>
          <template #empty>
            <span class="g-admin__muted">{{ $t('gaudium.admin.queue.no_tasks') }}</span>
          </template>
        </GTable>
      </GCard>

      <GCard :title="$t('gaudium.admin.queue.slots')" class="g-queue__slots" data-section="slots">
        <template #actions>
          <span class="g-queue__muted" data-stat="slots">{{
            $t('gaudium.admin.queue.slots_used', { used: slotsUsed, total: slotsTotal })
          }}</span>
        </template>
        <div v-for="slot in agentSlots" :key="slot.agent.id" class="g-queue__agent" data-agent>
          <span class="g-admin__mono g-queue__agent-name" :title="agentName(slot.agent)">{{
            agentName(slot.agent)
          }}</span>
          <span
            class="g-queue__cap"
            role="img"
            :aria-label="$t('gaudium.admin.queue.slots_used', { used: slot.used, total: slot.agent.capacity })"
          >
            <i
              v-for="index in Math.min(slot.agent.capacity, MAX_CELLS)"
              :key="index"
              :class="{ 'g-queue__cap--on': index <= slot.used }"
            />
          </span>
          <span class="g-queue__muted g-admin__mono" data-cell="used">{{ `${slot.used}/${slot.agent.capacity}` }}</span>
        </div>
        <p v-if="agentSlots.length === 0" class="g-admin__muted">{{ $t('gaudium.admin.queue.no_agents') }}</p>
      </GCard>
    </div>
  </div>
</template>

<script lang="ts" setup>
import { computed, inject, ref } from 'vue';
import { useI18n } from 'vue-i18n';

import Icon from '~/components/atomic/Icon.vue';
import type { IconNames } from '~/components/atomic/Icon.vue';
import useApiClient from '~/compositions/useApiClient';
import { useInterval } from '~/compositions/useInterval';
import useNotifications from '~/compositions/useNotifications';
import { usePaginate } from '~/compositions/usePaginate';
import { useWPTitle } from '~/compositions/useWPTitle';
import type { Agent, QueueInfo, Task } from '~/lib/api/types';

import { agentContact, agentName } from '../../features/agents/agent-status';
import PageHeader from '../../layout/PageHeader.vue';
import GBadge from '../../ui/GBadge.vue';
import GButton from '../../ui/GButton.vue';
import GCard from '../../ui/GCard.vue';
import GNote from '../../ui/GNote.vue';
import GTable from '../../ui/GTable.vue';
import type { TableColumn } from '../../ui/types';
import { SET_ADMIN_QUEUE_COUNT } from './admin-counts';

// The queue of the server (upstream AdminQueue.vue and AdminQueueStats.vue): tasks completed since
// the start, the bar of free, running, pending and waiting-on-dependency slots, the tasks with
// workflow, repository, pipeline, state and agent, and the slots of each agent in contact (its
// capacity against the tasks it runs). It loads at once and every 5 s while open (one queue
// request and the agent pages each time), and stops on leave. Pause and resume work as upstream:
// call, reload, toast. The menu's queue count follows what this screen sees.
type Status = 'running' | 'pending' | 'waiting_on_deps';
type Row = Task & { status: Status };

const MAX_CELLS = 16;

const apiClient = useApiClient();
const notifications = useNotifications();
const { t, locale } = useI18n();
const setQueueCount = inject(SET_ADMIN_QUEUE_COUNT, undefined);

const info = ref<QueueInfo>();
const agents = ref<Agent[]>([]);
const stats = computed(() => info.value?.stats);

const tasks = computed<Row[]>(() => {
  const list: Row[] = [
    ...(info.value?.running ?? []).map((task) => ({ ...task, status: 'running' as const })),
    ...(info.value?.pending ?? []).map((task) => ({ ...task, status: 'pending' as const })),
    ...(info.value?.waiting_on_deps ?? []).map((task) => ({ ...task, status: 'waiting_on_deps' as const })),
  ];
  return list.toSorted((a, b) => a.id - b.id);
});

async function loadAgents(): Promise<Agent[]> {
  try {
    return await usePaginate(async (page) => (await apiClient.getAgents({ page })) ?? []);
  } catch {
    // The slots keep the last list; the queue itself still refreshes.
    return agents.value;
  }
}

async function load() {
  const [queue, list] = await Promise.all([apiClient.getQueueInfo(), loadAgents()]);
  info.value = queue;
  agents.value = list;
  setQueueCount?.(tasks.value.length);
}

useInterval(load, 5 * 1000);

async function pause() {
  await apiClient.pauseQueue();
  await load();
  notifications.notify({ title: t('admin.settings.queue.paused'), type: 'success' });
}

async function resume() {
  await apiClient.resumeQueue();
  await load();
  notifications.notify({ title: t('admin.settings.queue.resumed'), type: 'success' });
}

function number(value: number): string {
  return new Intl.NumberFormat(locale.value).format(value);
}

const segments = computed(() => {
  const s = stats.value;
  return [
    { key: 'free', label: t('admin.settings.queue.stats.worker_count'), value: s?.worker_count ?? 0 },
    { key: 'running', label: t('admin.settings.queue.stats.running_count'), value: s?.running_count ?? 0 },
    { key: 'pending', label: t('admin.settings.queue.stats.pending_count'), value: s?.pending_count ?? 0 },
    {
      key: 'waiting',
      label: t('admin.settings.queue.stats.waiting_on_deps_count'),
      value: s?.waiting_on_deps_count ?? 0,
    },
  ];
});

const slotTotal = computed(() => segments.value.reduce((sum, segment) => sum + segment.value, 0));
const barLabel = computed(() => segments.value.map((segment) => `${segment.label} ${segment.value}`).join(', '));

const columns = computed<TableColumn[]>(() => [
  { key: 'status', label: '', width: '36px' },
  { key: 'workflow', label: t('gaudium.admin.queue.columns.workflow') },
  { key: 'state', label: t('gaudium.admin.queue.columns.state') },
  { key: 'agent', label: t('gaudium.admin.queue.columns.agent') },
]);

const statusIcon: Record<Status, IconNames> = {
  running: 'status-running',
  pending: 'status-pending',
  waiting_on_deps: 'status-declined',
};

const statusText = computed<Record<Status, string>>(() => ({
  running: t('admin.settings.queue.task_running'),
  pending: t('admin.settings.queue.task_pending'),
  waiting_on_deps: t('admin.settings.queue.task_waiting_on_deps'),
}));

function stateText(task: Row): string {
  if (task.status === 'running') return t('gaudium.admin.queue.state.running');
  if (task.status === 'pending') return t('gaudium.admin.queue.state.pending');
  if (task.dependencies?.length) {
    return t('gaudium.admin.queue.state.waiting_for', { deps: task.dependencies.join(', ') });
  }
  return t('gaudium.admin.queue.state.waiting');
}

// The labels besides the repository, already shown: empty values and org-id stay out, as upstream.
function otherLabels(labels: Record<string, string>): [string, string][] {
  return Object.entries(labels ?? {}).filter(([key, value]) => value && key !== 'org-id' && key !== 'repo');
}

// Agents in contact with a capacity, and any agent running a task, with the tasks each runs.
const agentSlots = computed(() => {
  const now = Date.now();
  const used = new Map<number, number>();
  for (const task of info.value?.running ?? []) used.set(task.agent_id, (used.get(task.agent_id) ?? 0) + 1);
  return agents.value
    .filter((agent) => used.has(agent.id) || (agent.capacity > 0 && agentContact(agent, now) === 'online'))
    .map((agent) => ({ agent, used: used.get(agent.id) ?? 0 }))
    .toSorted((a, b) => agentName(a.agent).localeCompare(agentName(b.agent)));
});

const slotsUsed = computed(() => agentSlots.value.reduce((sum, slot) => sum + slot.used, 0));
const slotsTotal = computed(() => agentSlots.value.reduce((sum, slot) => sum + Math.max(slot.agent.capacity, 0), 0));

useWPTitle(computed(() => [t('admin.settings.queue.queue'), t('admin.settings.settings')]));
</script>

<style src="./admin.css" scoped></style>

<style scoped>
.g-queue__stats {
  padding: 18px 20px;
  border: 1px solid var(--g-border);
  border-radius: var(--g-radius-lg);
  background: var(--g-surface);
  box-shadow: var(--g-shadow-sm);
}

.g-queue__head {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  gap: 6px 10px;
}

.g-queue__completed {
  font:
    500 24px/32px var(--font-mono),
    monospace;
}

.g-queue__spacer {
  flex: 1;
}

.g-queue__muted {
  color: var(--g-text-3);
  font-size: 13px;
}

.g-queue__bar {
  display: flex;
  gap: 2px;
  height: 12px;
  margin: 16px 0 12px;
  border-radius: 6px;
  overflow: hidden;
}

.g-queue__seg--free {
  background: var(--g-ok);
}

.g-queue__seg--running {
  background: var(--g-run);
}

.g-queue__seg--pending {
  background: var(--g-idle);
}

.g-queue__seg--waiting {
  background: var(--g-warn);
}

.g-queue__legend {
  display: flex;
  flex-wrap: wrap;
  gap: 8px 28px;
  margin-top: 12px;
  color: var(--g-text-2);
  font-size: 13px;
}

.g-queue__legend > div {
  display: flex;
  align-items: center;
  gap: 8px;
}

.g-queue__swatch {
  width: 10px;
  height: 10px;
  border-radius: 3px;
}

.g-queue__value {
  color: var(--g-text);
  font:
    500 13px/20px var(--font-mono),
    monospace;
}

.g-queue__grid {
  display: grid;
  grid-template-columns: minmax(0, 1.6fr) minmax(0, 1fr);
  align-items: start;
  gap: 16px;
}

.g-queue__status {
  display: inline-flex;
  width: 18px;
  height: 18px;
}

.g-queue__status :deep(svg) {
  width: 18px;
  height: 18px;
}

.g-queue__status--running {
  color: var(--g-run);
}

.g-queue__status--pending {
  color: var(--g-text-3);
}

.g-queue__status--waiting_on_deps {
  color: var(--g-warn-text);
}

.g-queue__sub {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 4px 8px;
  margin-top: 2px;
  color: var(--g-text-3);
  font-size: 12px;
  line-height: 18px;
}

.g-queue__link {
  color: var(--g-accent-text);
  font-family: var(--font-mono), monospace;
}

.g-queue__link:hover {
  text-decoration: underline;
}

.g-queue__link:focus-visible {
  outline: 2px solid var(--g-focus);
  outline-offset: 2px;
}

.g-queue__label {
  padding: 0 6px;
  border: 1px solid var(--g-border);
  border-radius: 6px;
  background: var(--g-surface-2);
  color: var(--g-text-2);
  font:
    11px/18px var(--font-mono),
    monospace;
  white-space: nowrap;
}

.g-queue__state {
  color: var(--g-text-2);
  font-size: 13px;
  white-space: nowrap;
}

.g-queue__agent {
  display: grid;
  grid-template-columns: minmax(0, 150px) 1fr auto;
  align-items: center;
  gap: 10px;
  min-height: 28px;
  font-size: 13px;
}

.g-queue__agent-name {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.g-queue__cap {
  display: inline-flex;
  flex-wrap: wrap;
  gap: 3px;
}

.g-queue__cap i {
  width: 14px;
  height: 10px;
  border-radius: 3px;
  background: var(--g-surface-3);
  box-shadow: inset 0 0 0 1px var(--g-border);
}

.g-queue__cap i.g-queue__cap--on {
  background: var(--g-run);
  box-shadow: none;
}

@media (max-width: 1100px) {
  .g-queue__grid {
    grid-template-columns: minmax(0, 1fr);
  }
}
</style>
