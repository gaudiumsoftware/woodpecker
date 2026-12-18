import { enableAutoUnmount, flushPromises, mount } from '@vue/test-utils';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createMemoryHistory, createRouter } from 'vue-router';

import type { Agent, Org } from '~/lib/api/types';

import { testI18n } from '../../ui/test-i18n';
import type { AgentScope } from './agent-api';
import AgentManager from './AgentManager.vue';

const api = {
  getAgents: vi.fn(),
  createAgent: vi.fn(),
  updateAgent: vi.fn(),
  deleteAgent: vi.fn(),
  getOrgAgents: vi.fn(),
  createOrgAgent: vi.fn(),
  updateOrgAgent: vi.fn(),
  deleteOrgAgent: vi.fn(),
  getOrg: vi.fn(),
  updateOrg: vi.fn(),
};
vi.mock('~/compositions/useApiClient', () => ({ default: () => api }));

const notify = vi.fn();
vi.mock('~/compositions/useNotifications', () => ({ default: () => ({ notify }) }));

const NOW = new Date('2026-12-18T12:00:00Z').getTime();
const minutesAgo = (minutes: number) => NOW / 1000 - minutes * 60;

function agent(id: number, extra: Partial<Agent> = {}): Agent {
  return {
    id,
    name: `runner-${id}`,
    owner_id: -1,
    org_id: -1,
    token: `token-${id}`,
    created: 0,
    updated: 0,
    last_contact: minutesAgo(1),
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

function org(extra: Partial<Org> = {}): Org {
  return { id: 3, forge_id: 1, name: 'acme', is_user: false, require_org_agents: false, ...extra } as Org;
}

const view = { template: '<div />' };
let router: ReturnType<typeof createRouter>;

async function mountManager(props: { scope: AgentScope; orgId?: number; org?: Org }, path = '/agents') {
  router = createRouter({ history: createMemoryHistory(), routes: [{ path: '/agents', component: view }] });
  await router.push(path);
  const wrapper = mount(AgentManager, {
    props: { description: 'Agents of this place', ...props },
    global: { plugins: [router, testI18n] },
    attachTo: document.body,
  });
  await flushPromises();
  return wrapper;
}

type Wrapper = Awaited<ReturnType<typeof mountManager>>;
const rows = (wrapper: Wrapper) => wrapper.findAll('tbody tr').filter((r) => !r.find('.g-table__empty').exists());
const dialog = () => document.querySelector('[role="dialog"]');
const inDialog = <T extends Element = HTMLElement>(selector: string) => dialog()?.querySelector<T>(selector) ?? null;

async function type(selector: string, value: string) {
  const field = inDialog<HTMLInputElement>(selector)!;
  field.value = value;
  field.dispatchEvent(new Event('input'));
  await flushPromises();
}

async function submitForm() {
  inDialog<HTMLFormElement>('form')!.dispatchEvent(new Event('submit', { cancelable: true }));
  await flushPromises();
}

enableAutoUnmount(afterEach);

beforeEach(() => {
  vi.clearAllMocks();
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(NOW);
  for (const fn of Object.values(api)) fn.mockResolvedValue(undefined);
  api.getAgents.mockResolvedValue([]);
  api.getOrgAgents.mockResolvedValue([]);
  api.getOrg.mockResolvedValue(org());
});

afterEach(() => {
  vi.useRealTimers();
});

// Each scope with the calls of its upstream view (AdminAgents, OrgAgents, UserAgents).
const SCOPES = [
  {
    props: { scope: 'admin' as const },
    list: () => api.getAgents,
    listArgs: <unknown[]>[{ page: 1 }],
    create: () => api.createAgent,
    createArgs: (name: string): unknown[] => [expect.objectContaining({ name })],
    update: () => api.updateAgent,
    updateArgs: (a: Agent): unknown[] => [expect.objectContaining({ id: a.id, name: 'renamed' })],
    remove: () => api.deleteAgent,
    removeArgs: (a: Agent): unknown[] => [expect.objectContaining({ id: a.id })],
  },
  {
    props: { scope: 'org' as const, orgId: 3 },
    list: () => api.getOrgAgents,
    listArgs: <unknown[]>[3, { page: 1 }],
    create: () => api.createOrgAgent,
    createArgs: (name: string): unknown[] => [3, expect.objectContaining({ name })],
    update: () => api.updateOrgAgent,
    updateArgs: (a: Agent): unknown[] => [3, a.id, expect.objectContaining({ id: a.id, name: 'renamed' })],
    remove: () => api.deleteOrgAgent,
    removeArgs: (a: Agent): unknown[] => [3, a.id],
  },
  {
    props: { scope: 'user' as const, orgId: 5 },
    list: () => api.getOrgAgents,
    listArgs: <unknown[]>[5, { page: 1 }],
    create: () => api.createOrgAgent,
    createArgs: (name: string): unknown[] => [5, expect.objectContaining({ name })],
    update: () => api.updateOrgAgent,
    updateArgs: (a: Agent): unknown[] => [5, a.id, expect.objectContaining({ id: a.id, name: 'renamed' })],
    remove: () => api.deleteOrgAgent,
    removeArgs: (a: Agent): unknown[] => [5, a.id],
  },
];

describe.each(SCOPES)('agent manager ($props.scope)', (s) => {
  const own = agent(7);

  beforeEach(() => {
    s.list().mockResolvedValue([own]);
  });

  it('lists the agents with the call of its upstream view', async () => {
    const wrapper = await mountManager(s.props);

    expect(s.list()).toHaveBeenCalledWith(...s.listArgs);
    expect(rows(wrapper)).toHaveLength(1);
    expect(rows(wrapper)[0].text()).toContain('runner-7');
  });

  it('creates an agent and then shows its token', async () => {
    s.create().mockResolvedValue(agent(9, { name: 'new-runner', token: 'fresh-token' }));
    const wrapper = await mountManager(s.props);

    await wrapper.find('[data-action="add"]').trigger('click');
    expect(inDialog('[data-field="token"]')).toBeNull();
    expect(dialog()?.textContent).not.toContain('fresh-token');

    await type('[data-field="name"]', 'new-runner');
    await submitForm();

    expect(s.create()).toHaveBeenCalledWith(...s.createArgs('new-runner'));
    expect(notify).toHaveBeenCalledWith({ title: 'Agent created', type: 'success' });
    // The dialog stays open on the created agent, with its token and the note to copy it.
    expect(inDialog('[data-field="token"]')?.textContent).toContain('fresh-token');
    expect(inDialog('[data-note="created"]')).not.toBeNull();
    expect(inDialog('[data-field="id"]')?.textContent).toContain('9');
    expect(document.querySelector('[data-action="submit"]')?.textContent).toContain('Save agent');
    expect(wrapper.emitted('changed')).toHaveLength(1);
  });

  it('saves an edited agent and closes the form', async () => {
    s.update().mockResolvedValue(own);
    const wrapper = await mountManager(s.props);

    await rows(wrapper)[0].find('[data-action="edit"]').trigger('click');
    expect(inDialog('[data-field="token"]')?.textContent).toContain('token-7');
    expect(inDialog('[data-note="created"]')).toBeNull();
    await type('[data-field="name"]', 'renamed');
    await submitForm();

    expect(s.update()).toHaveBeenCalledWith(...s.updateArgs(own));
    expect(notify).toHaveBeenCalledWith({ title: 'Agent saved', type: 'success' });
    expect(dialog()).toBeNull();
  });

  it('deletes an agent only after the confirmation', async () => {
    const wrapper = await mountManager(s.props);

    await rows(wrapper)[0].find('[data-action="delete"]').trigger('click');
    expect(s.remove()).not.toHaveBeenCalled();
    expect(dialog()?.textContent).toContain('Do you really want to delete this agent?');

    document.querySelector<HTMLButtonElement>('[data-confirm="ok"]')!.click();
    await flushPromises();

    expect(s.remove()).toHaveBeenCalledWith(...s.removeArgs(own));
    expect(notify).toHaveBeenCalledWith({ title: 'Agent deleted', type: 'success' });
  });
});

describe('agent manager', () => {
  it('shows name, platform, backend, capacity, version, reported labels and last contact', async () => {
    api.getAgents.mockResolvedValue([
      agent(7, {
        name: 'runner-7',
        platform: 'linux/arm64',
        backend: 'kubernetes',
        capacity: 4,
        version: '3.20.1',
        custom_labels: { zone: 'eu', gpu: 'yes' },
        last_contact: minutesAgo(3),
      }),
      agent(8, { name: '', last_contact: 0, capacity: -1, platform: '', backend: '', version: '' }),
    ]);
    const wrapper = await mountManager({ scope: 'admin' });

    const headers = wrapper.findAll('thead th').map((th) => th.text());
    expect(headers).toEqual(['Agent', 'Platform', 'Backend', 'Capacity', 'Version', 'Last contact', '']);
    const [first, second] = rows(wrapper);
    expect(first.text()).toContain('runner-7');
    expect(first.text()).toContain('linux/arm64');
    expect(first.text()).toContain('kubernetes');
    expect(first.find('[data-cell="capacity"]').text()).toBe('4');
    expect(first.text()).toContain('3.20.1');
    expect(first.text()).toContain('zone=eu, gpu=yes');
    expect(first.find('[data-cell="last_contact"]').text()).toBe('3 minutes ago');
    // An agent without a name, that never connected.
    expect(second.find('[data-cell="name"]').text()).toBe('Agent 8');
    expect(second.find('[data-cell="last_contact"]').text()).toBe('Never');
    expect(second.find('[data-cell="capacity"]').text()).toBe('—');
  });

  it('marks only the agent without contact for more than 10 minutes', async () => {
    api.getAgents.mockResolvedValue([
      agent(1, { last_contact: minutesAgo(9) }),
      agent(2, { last_contact: minutesAgo(11) }),
    ]);
    const wrapper = await mountManager({ scope: 'admin' });

    const [nine, eleven] = rows(wrapper);
    expect(nine.find('[data-contact]').attributes('data-contact')).toBe('online');
    expect(nine.find('.g-agents__stale').exists()).toBe(false);
    expect(eleven.find('[data-contact]').attributes('data-contact')).toBe('stale');
    expect(eleven.find('.g-agents__stale').exists()).toBe(true);
    expect(eleven.find('[role="img"]').attributes('aria-label')).toBe('No contact for more than 10 minutes');
  });

  it('filters by contact', async () => {
    api.getAgents.mockResolvedValue([
      agent(1, { last_contact: minutesAgo(2) }),
      agent(2, { last_contact: minutesAgo(60) }),
      agent(3, { last_contact: 0 }),
    ]);
    const wrapper = await mountManager({ scope: 'admin' });

    const chip = (label: string) => wrapper.findAll('.g-seg__option').find((b) => b.text().startsWith(label))!;
    expect(chip('No contact').text()).toContain('1');
    await chip('No contact').trigger('click');
    expect(rows(wrapper).map((r) => r.find('[data-cell="name"]').text())).toEqual(['runner-2']);
    await chip('Never connected').trigger('click');
    expect(rows(wrapper).map((r) => r.find('[data-cell="name"]').text())).toEqual(['runner-3']);
  });

  it('shows the org badge and the disabled badge on the admin scope only', async () => {
    const list = [agent(1, { org_id: 4, no_schedule: true }), agent(2)];
    api.getAgents.mockResolvedValue(list);
    api.getOrgAgents.mockResolvedValue(list);

    const admin = await mountManager({ scope: 'admin' });
    expect(rows(admin)[0].find('[data-badge="org"]').text()).toBe('org: 4');
    expect(rows(admin)[0].find('[data-badge="disabled"]').exists()).toBe(true);
    expect(rows(admin)[1].find('[data-badge="org"]').exists()).toBe(false);
    admin.unmount();

    const orgScope = await mountManager({ scope: 'org', orgId: 4, org: org({ id: 4 }) });
    expect(rows(orgScope)[0].find('[data-badge="org"]').exists()).toBe(false);
    expect(rows(orgScope)[0].find('[data-badge="disabled"]').exists()).toBe(true);
  });

  it('shows the empty state with the add action', async () => {
    const wrapper = await mountManager({ scope: 'admin' });

    expect(wrapper.text()).toContain('There are no agents yet.');
    await wrapper.find('[data-action="add-first"]').trigger('click');
    expect(dialog()?.textContent).toContain('Add agent');
  });

  it('opens the agent of ?agent=<id> and keeps the open agent in the query', async () => {
    api.getAgents.mockImplementation(async ({ page }: { page: number }) =>
      page === 1 ? [agent(1)] : page === 2 ? [agent(42)] : [],
    );
    await mountManager({ scope: 'admin' }, '/agents?agent=42');

    expect(inDialog('[data-field="id"]')?.textContent).toContain('42');

    document.querySelector<HTMLButtonElement>('[data-action="cancel"]')!.click();
    await flushPromises();
    expect(router.currentRoute.value.query.agent).toBeUndefined();
  });

  it('has no "run only on these agents" switch on the admin scope', async () => {
    const wrapper = await mountManager({ scope: 'admin' });

    expect(wrapper.find('[data-field="require_org_agents"]').exists()).toBe(false);
    expect(api.getOrg).not.toHaveBeenCalled();
  });

  it('saves the organization switch at once on the org scope', async () => {
    api.updateOrg.mockResolvedValue(org({ require_org_agents: true }));
    const wrapper = await mountManager({ scope: 'org', orgId: 3, org: org() });

    expect(wrapper.text()).toContain('Run pipelines only on organization agents');
    await wrapper.find('[data-field="require_org_agents"] input').setValue(true);
    await flushPromises();

    expect(api.updateOrg).toHaveBeenCalledWith(3, { require_org_agents: true });
    expect(notify).toHaveBeenCalledWith({ title: 'Organization settings saved', type: 'success' });
    expect(wrapper.emitted('update:org')?.at(-1)).toEqual([org({ require_org_agents: true })]);
  });

  it('loads the personal organization for the switch on the user scope', async () => {
    api.getOrg.mockResolvedValue(org({ id: 5, is_user: true, require_org_agents: true }));
    api.updateOrg.mockResolvedValue(org({ id: 5, is_user: true }));
    const wrapper = await mountManager({ scope: 'user', orgId: 5 });

    expect(api.getOrg).toHaveBeenCalledWith(5);
    expect(wrapper.text()).toContain('Run pipelines only on your agents');
    const box = wrapper.find<HTMLInputElement>('[data-field="require_org_agents"] input');
    expect(box.element.checked).toBe(true);

    await box.setValue(false);
    await flushPromises();
    expect(api.updateOrg).toHaveBeenCalledWith(5, { require_org_agents: false });
    expect(notify).toHaveBeenCalledWith({ title: 'User settings saved', type: 'success' });
  });
});
