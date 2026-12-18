import { enableAutoUnmount, flushPromises, mount } from '@vue/test-utils';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createMemoryHistory, createRouter } from 'vue-router';

import type { Agent, QueueInfo, Task } from '~/lib/api/types';

import { testI18n } from '../../ui/test-i18n';
import { SET_ADMIN_QUEUE_COUNT } from './admin-counts';
import AdminQueueView from './AdminQueueView.vue';

const api = {
  getQueueInfo: vi.fn(),
  getAgents: vi.fn(),
  pauseQueue: vi.fn(),
  resumeQueue: vi.fn(),
};
vi.mock('~/compositions/useApiClient', () => ({ default: () => api }));

const notify = vi.fn();
vi.mock('~/compositions/useNotifications', () => ({ default: () => ({ notify }) }));

const NOW = new Date('2026-12-18T12:00:00Z').getTime();

function task(id: number, extra: Partial<Task> = {}): Task {
  return {
    id,
    pid: 2,
    name: `build-${id}`,
    labels: { platform: 'linux/amd64', repo: 'acme/app', 'org-id': '3', backend: '' },
    dependencies: [],
    dep_status: {},
    run_on: [],
    agent_id: 0,
    agent_name: '',
    pipeline_id: 50,
    pipeline_number: 108,
    repo_id: 7,
    ...extra,
  };
}

function agent(id: number, extra: Partial<Agent> = {}): Agent {
  return {
    id,
    name: `runner-${id}`,
    owner_id: -1,
    org_id: -1,
    token: '',
    created: 0,
    updated: 0,
    last_contact: NOW / 1000 - 30,
    platform: 'linux/amd64',
    backend: 'docker',
    capacity: 2,
    version: '3.21.0',
    no_schedule: false,
    custom_labels: {},
    filters: {},
    ...extra,
  };
}

function queue(extra: Partial<QueueInfo> = {}): QueueInfo {
  return {
    running: [task(11, { agent_id: 1, agent_name: 'runner-1' })],
    pending: [task(13)],
    waiting_on_deps: [task(12, { name: 'deploy', dependencies: ['build', 'test'] })],
    stats: { worker_count: 23, running_count: 1, pending_count: 1, waiting_on_deps_count: 6, completed_count: 18764 },
    paused: false,
    ...extra,
  };
}

const view = { template: '<div />' };
const router = createRouter({
  history: createMemoryHistory(),
  routes: [
    { path: '/', component: view },
    { path: '/repos/:repoId/pipeline/:pipelineId/:stepId?', name: 'repo-pipeline', component: view },
  ],
});

const setQueueCount = vi.fn();

async function mountQueue() {
  const wrapper = mount(AdminQueueView, {
    global: { plugins: [router, testI18n], provide: { [SET_ADMIN_QUEUE_COUNT]: setQueueCount } },
  });
  await flushPromises();
  return wrapper;
}

type Wrapper = Awaited<ReturnType<typeof mountQueue>>;
const rows = (wrapper: Wrapper) => wrapper.findAll('tbody tr').filter((r) => !r.find('.g-table__empty').exists());
const stat = (wrapper: Wrapper, key: string) => wrapper.find(`.g-queue__legend [data-stat="${key}"]`).text();

enableAutoUnmount(afterEach);

beforeEach(() => {
  vi.clearAllMocks();
  vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval', 'Date'] });
  vi.setSystemTime(NOW);
  api.getQueueInfo.mockResolvedValue(queue());
  api.getAgents.mockImplementation(async ({ page }: { page: number }) =>
    page === 1
      ? [
          agent(1),
          agent(2, { capacity: 4 }),
          agent(3, { last_contact: NOW / 1000 - 3600 }),
          agent(4, { capacity: -1, last_contact: 0 }),
        ]
      : [],
  );
  api.pauseQueue.mockResolvedValue(undefined);
  api.resumeQueue.mockResolvedValue(undefined);
});

afterEach(() => {
  vi.useRealTimers();
});

describe('adminQueueView', () => {
  it('shows the numbers of /api/queue/info', async () => {
    const wrapper = await mountQueue();

    expect(wrapper.find('[data-stat="completed"]').text()).toBe('18,764');
    expect(wrapper.text()).toContain('tasks completed since the last restart');
    expect(stat(wrapper, 'free')).toBe('Free23');
    expect(stat(wrapper, 'running')).toBe('Running1');
    expect(stat(wrapper, 'pending')).toBe('Pending1');
    expect(stat(wrapper, 'waiting')).toBe('Waiting on dependencies6');
    expect(wrapper.find('[data-bar]').attributes('aria-label')).toBe(
      'Free 23, Running 1, Pending 1, Waiting on dependencies 6',
    );
    expect(wrapper.findAll('[data-bar] i')).toHaveLength(4);
  });

  it('lists the tasks by id with workflow, repository, pipeline, state and agent', async () => {
    const wrapper = await mountQueue();

    const list = rows(wrapper);
    expect(list.map((r) => r.find('[data-cell="workflow"]').text())).toEqual(['build-11', 'deploy', 'build-13']);
    const [running, waiting, pending] = list;
    expect(running.find('[data-cell="repo"]').text()).toBe('acme/app');
    expect(running.find('[data-cell="pipeline"]').text()).toBe('#108');
    expect(running.find('[data-cell="pipeline"]').attributes('href')).toBe('/repos/7/pipeline/108/2');
    expect(running.find('[data-cell="state"]').text()).toBe('running');
    expect(running.find('[data-cell="agent"]').text()).toBe('runner-1');
    expect(running.find('[role="img"]').attributes('aria-label')).toBe('Task is running');
    expect(waiting.find('[data-cell="state"]').text()).toBe('waiting for build, test');
    expect(waiting.find('[role="img"]').attributes('aria-label')).toBe('Task is waiting on dependencies');
    expect(pending.find('[data-cell="state"]').text()).toBe('pending');
    expect(pending.find('[data-cell="agent"]').text()).toBe('—');
    // Empty labels and org-id stay out; the repository shows on its own.
    expect(running.findAll('[data-cell="label"]').map((l) => l.text())).toEqual(['platform: linux/amd64']);
    expect(wrapper.text()).toContain('3 now');
  });

  it('shows the slots of each agent in contact against the tasks it runs', async () => {
    const wrapper = await mountQueue();

    const agents = wrapper.findAll('[data-agent]');
    expect(agents.map((a) => a.text())).toEqual(['runner-11/2', 'runner-20/4']);
    expect(agents[0].findAll('.g-queue__cap--on')).toHaveLength(1);
    expect(wrapper.find('[data-stat="slots"]').text()).toBe('1/6 in use');
  });

  it('hands the task count to the admin menu', async () => {
    await mountQueue();

    expect(setQueueCount).toHaveBeenCalledWith(3);
  });

  it('refreshes every 5 s, the queue and the agents, and stops when the screen closes', async () => {
    const wrapper = await mountQueue();
    expect(api.getQueueInfo).toHaveBeenCalledTimes(1);
    expect(api.getAgents).toHaveBeenCalledTimes(1);

    api.getQueueInfo.mockResolvedValue(queue({ running: [], pending: [], waiting_on_deps: [] }));
    vi.advanceTimersByTime(4999);
    await flushPromises();
    expect(api.getQueueInfo).toHaveBeenCalledTimes(1);

    vi.advanceTimersByTime(1);
    await flushPromises();
    expect(api.getQueueInfo).toHaveBeenCalledTimes(2);
    expect(api.getAgents).toHaveBeenCalledTimes(2);
    expect(rows(wrapper)).toHaveLength(0);
    expect(wrapper.text()).toContain('No task in the queue right now.');
    expect(setQueueCount).toHaveBeenLastCalledWith(0);

    wrapper.unmount();
    vi.advanceTimersByTime(15000);
    await flushPromises();
    expect(api.getQueueInfo).toHaveBeenCalledTimes(2);
  });

  it('offers Pause while the queue runs, and pauses as upstream', async () => {
    const wrapper = await mountQueue();

    expect(wrapper.find('[data-badge="state"]').text()).toBe('Processing');
    expect(wrapper.find('[data-action="resume"]').exists()).toBe(false);
    expect(wrapper.find('[data-note="paused"]').exists()).toBe(false);

    api.getQueueInfo.mockResolvedValue(queue({ paused: true }));
    await wrapper.find('[data-action="pause"]').trigger('click');
    await flushPromises();

    expect(api.pauseQueue).toHaveBeenCalledOnce();
    expect(api.getQueueInfo).toHaveBeenCalledTimes(2);
    expect(notify).toHaveBeenCalledWith({ title: 'Queue is paused', type: 'success' });
    expect(wrapper.find('[data-action="resume"]').text()).toBe('Resume');
  });

  it('shows a paused queue and offers Resume', async () => {
    api.getQueueInfo.mockResolvedValue(queue({ paused: true }));
    const wrapper = await mountQueue();

    expect(wrapper.find('[data-badge="state"]').text()).toBe('Paused');
    expect(wrapper.find('[data-note="paused"]').exists()).toBe(true);
    expect(wrapper.find('[data-action="pause"]').exists()).toBe(false);

    api.getQueueInfo.mockResolvedValue(queue());
    await wrapper.find('[data-action="resume"]').trigger('click');
    await flushPromises();

    expect(api.resumeQueue).toHaveBeenCalledOnce();
    expect(notify).toHaveBeenCalledWith({ title: 'Queue is resumed', type: 'success' });
    expect(wrapper.find('[data-action="pause"]').exists()).toBe(true);
  });

  it('shows no bar when there are no slots at all', async () => {
    api.getQueueInfo.mockResolvedValue(
      queue({
        running: [],
        pending: [],
        waiting_on_deps: [],
        stats: { worker_count: 0, running_count: 0, pending_count: 0, waiting_on_deps_count: 0, completed_count: 5 },
      }),
    );
    const wrapper = await mountQueue();

    expect(wrapper.find('[data-bar]').exists()).toBe(false);
    expect(wrapper.find('[data-stat="completed"]').text()).toBe('5');
  });
});
