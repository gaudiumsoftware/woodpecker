import { enableAutoUnmount, flushPromises, mount } from '@vue/test-utils';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { defineComponent, h } from 'vue';
import { createMemoryHistory, createRouter, RouterView } from 'vue-router';

import { testI18n } from '../../ui/test-i18n';
import UserLayout from './UserLayout.vue';

interface AuthUser {
  login: string;
  admin: boolean;
  avatar_url: string;
}
const auth = vi.hoisted((): { user?: AuthUser } => ({}));
vi.mock('~/compositions/useAuthentication', () => ({ default: () => auth }));

const config = vi.hoisted(() => ({ userRegisteredAgents: true, rootPath: '/ci' }));
vi.mock('~/compositions/useConfig', () => ({ default: () => config }));

const section = defineComponent({ setup: () => () => h('p', { class: 'section' }, 'section') });
const router = createRouter({
  history: createMemoryHistory(),
  routes: [
    {
      path: '/user',
      component: defineComponent({ setup: () => () => h(UserLayout) }),
      children: [
        { path: '', name: 'user', component: section },
        { path: 'secrets', name: 'user-secrets', component: section },
        { path: 'registries', name: 'user-registries', component: section },
        { path: 'cli-and-api', name: 'user-cli-and-api', component: section },
        { path: 'agents', name: 'user-agents', component: section },
      ],
    },
  ],
});

async function mountUser(path = '/user') {
  await router.push(path);
  const wrapper = mount({ render: () => h(RouterView) }, { global: { plugins: [router, testI18n] } });
  await flushPromises();
  return wrapper;
}

type Wrapper = Awaited<ReturnType<typeof mountUser>>;
const labels = (wrapper: Wrapper) => wrapper.findAll('.g-snl__item').map((item) => item.text());

enableAutoUnmount(afterEach);

beforeEach(() => {
  auth.user = { login: 'alice', admin: false, avatar_url: '' };
  config.userRegisteredAgents = true;
});

describe('userLayout', () => {
  it('lists Account, Secrets, Registries, CLI and API and Agents, in the upstream order', async () => {
    const wrapper = await mountUser();

    expect(labels(wrapper)).toEqual(['Account', 'Secrets', 'Registries', 'CLI and API', 'Agents']);
    expect(wrapper.findAll('.g-snl__item').map((item) => item.attributes('href'))).toEqual([
      '/user',
      '/user/secrets',
      '/user/registries',
      '/user/cli-and-api',
      '/user/agents',
    ]);
    expect(wrapper.get('.g-snl__item--on').text()).toBe('Account');
    expect(wrapper.find('.section').exists()).toBe(true);
  });

  it('marks the current section', async () => {
    const wrapper = await mountUser('/user/cli-and-api');

    expect(wrapper.get('[aria-current="page"]').text()).toBe('CLI and API');
  });

  it('leaves Agents out when the server does not let users register agents', async () => {
    config.userRegisteredAgents = false;
    const wrapper = await mountUser();

    expect(labels(wrapper)).toEqual(['Account', 'Secrets', 'Registries', 'CLI and API']);
  });

  it('shows who is signed in and signs out through the server logout address', async () => {
    const wrapper = await mountUser();

    expect(wrapper.get('.g-user__login').text()).toBe('alice');
    const logout = wrapper.get('[data-action="logout"]');
    expect(logout.text()).toBe('Sign out');
    expect(logout.attributes('href')).toBe(`${window.location.protocol}//${window.location.host}/ci/logout`);
  });

  it('draws nothing without a session (the route sends guests to the login)', async () => {
    auth.user = undefined;
    const wrapper = await mountUser();

    expect(wrapper.find('.g-snl__item').exists()).toBe(false);
    expect(wrapper.find('.section').exists()).toBe(false);
  });
});
