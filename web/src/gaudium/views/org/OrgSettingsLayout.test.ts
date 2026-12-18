import { enableAutoUnmount, flushPromises, mount } from '@vue/test-utils';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { defineComponent, h, ref } from 'vue';
import { createMemoryHistory, createRouter, RouterView } from 'vue-router';

import type { Org, OrgPermissions } from '~/lib/api/types';

import { testI18n } from '../../ui/test-i18n';
import OrgSettingsLayout from './OrgSettingsLayout.vue';

const notify = vi.fn();
vi.mock('~/compositions/useNotifications', () => ({ default: () => ({ notify }) }));

const config = vi.hoisted(() => ({ userRegisteredAgents: true }));
vi.mock('~/compositions/useConfig', () => ({ default: () => config }));

const section = defineComponent({ setup: () => () => h('p', { class: 'section' }, 'section') });
const view = { template: '<div />' };
const router = createRouter({
  history: createMemoryHistory(),
  routes: [
    { path: '/', name: 'home', component: view },
    { path: '/orgs/:orgId', name: 'org', component: view },
    {
      path: '/orgs/:orgId/settings',
      component: defineComponent({ setup: () => () => h(OrgSettingsLayout) }),
      children: [
        { path: '', name: 'org-settings', redirect: { name: 'org-settings-secrets' } },
        { path: 'secrets', name: 'org-settings-secrets', component: section },
        { path: 'registries', name: 'org-settings-registries', component: section },
        { path: 'agents', name: 'org-settings-agents', component: section },
      ],
    },
  ],
});

const ORG = { id: 7, name: 'acme', is_user: false } as Org;

async function mountSettings(permissions: OrgPermissions = { member: true, admin: true }, path = '/orgs/7/settings') {
  await router.push(path);
  const wrapper = mount(
    { render: () => h(RouterView) },
    { global: { plugins: [router, testI18n], provide: { org: ref(ORG), 'org-permissions': ref(permissions) } } },
  );
  await flushPromises();
  return wrapper;
}

type Wrapper = Awaited<ReturnType<typeof mountSettings>>;
const labels = (wrapper: Wrapper) => wrapper.findAll('.g-snl__item').map((item) => item.text());

enableAutoUnmount(afterEach);

beforeEach(() => {
  vi.clearAllMocks();
  config.userRegisteredAgents = true;
});

describe('orgSettingsLayout', () => {
  it('opens on the secrets, as the upstream redirect of the settings route does', async () => {
    const wrapper = await mountSettings();

    expect(router.currentRoute.value.name).toBe('org-settings-secrets');
    expect(wrapper.find('.section').exists()).toBe(true);
    expect(wrapper.get('.g-snl__item--on').text()).toBe('Secrets');
  });

  it('lists Secrets, Registries and Agents, with a way back to the organization', async () => {
    const wrapper = await mountSettings();

    expect(labels(wrapper)).toEqual(['Secrets', 'Registries', 'Agents']);
    expect(wrapper.findAll('.g-snl__item').map((item) => item.attributes('href'))).toEqual([
      '/orgs/7/settings/secrets',
      '/orgs/7/settings/registries',
      '/orgs/7/settings/agents',
    ]);
    const back = wrapper.get('.g-snl__back');
    expect(back.text()).toBe('acme');
    expect(back.attributes('href')).toBe('/orgs/7');
  });

  it('leaves Agents out when the server does not let users register agents', async () => {
    config.userRegisteredAgents = false;
    const wrapper = await mountSettings();

    expect(labels(wrapper)).toEqual(['Secrets', 'Registries']);
  });

  it('sends anyone who is not an organization admin home with the upstream error, showing nothing', async () => {
    const wrapper = await mountSettings({ member: true, admin: false }, '/orgs/7/settings/registries');

    expect(notify).toHaveBeenCalledWith({
      type: 'error',
      title: 'You are not allowed to access the settings of this organization',
    });
    expect(router.currentRoute.value.name).toBe('home');
    expect(wrapper.find('.g-snl__item').exists()).toBe(false);
  });
});
