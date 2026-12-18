import { enableAutoUnmount, flushPromises, mount } from '@vue/test-utils';
import { createPinia, setActivePinia } from 'pinia';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createMemoryHistory, createRouter } from 'vue-router';

import useUserConfig from '~/compositions/useUserConfig';
import type { User } from '~/lib/api/types';

import { testI18n } from '../ui/test-i18n';
import TopBar from './TopBar.vue';

const getRepoList = vi.fn(async () => []);
const getPipelineFeed = vi.fn(async () => []);
const getAllRepos = vi.fn(async () => []);
vi.mock('~/compositions/useApiClient', () => ({ default: () => ({ getRepoList, getPipelineFeed, getAllRepos }) }));

const view = { template: '<div />' };
const router = createRouter({
  history: createMemoryHistory(),
  routes: [
    { path: '/', name: 'home', redirect: { name: 'repos' } },
    { path: '/repos', name: 'repos', component: view },
    { path: '/repos/:repoId', name: 'repo', component: view },
    { path: '/login', name: 'login', component: view },
    { path: '/admin', name: 'admin-settings', component: view },
    { path: '/user', name: 'user', component: view },
  ],
});

async function mountBar(user?: Partial<User>, path = '/repos') {
  window.WOODPECKER_USER = user ? ({ id: 1, login: 'alice', admin: false, ...user } as User) : undefined;
  await router.push(path);
  const wrapper = mount(TopBar, { global: { plugins: [router, testI18n] }, attachTo: document.body });
  await flushPromises();
  return wrapper;
}

type Wrapper = Awaited<ReturnType<typeof mountBar>>;
const adminEntry = (wrapper: Wrapper) => wrapper.find('a.g-top__admin');
const accountMenu = (wrapper: Wrapper) => wrapper.find('button[aria-label="Account menu"]');
const signIn = (wrapper: Wrapper) => wrapper.findAll('a').find((a) => a.text() === 'Sign in');

enableAutoUnmount(afterEach);

beforeEach(() => {
  setActivePinia(createPinia());
  getPipelineFeed.mockClear();
  useUserConfig().setUserConfig('redirectUrl', '');
});

afterEach(() => {
  window.WOODPECKER_USER = undefined;
});

describe('topBar', () => {
  it('the brand leads to the home', async () => {
    const wrapper = await mountBar({});
    const brand = wrapper.get('a.g-top__brand');

    expect(brand.text()).toBe('Woodpecker');
    expect(brand.attributes('href')).toBe('/');
  });

  it('a signed-in user gets the trail, the search, the running indicator, the theme and the account menu', async () => {
    const wrapper = await mountBar({});

    expect(wrapper.get('nav[aria-label="You are here"]').text()).toContain('Repositories');
    expect(wrapper.find('button.g-gsearch').exists()).toBe(true);
    expect(wrapper.find('button.g-running').exists()).toBe(true);
    expect(wrapper.find('button[aria-label="Theme"]').exists()).toBe(true);
    expect(accountMenu(wrapper).exists()).toBe(true);
    expect(signIn(wrapper)).toBeUndefined();
  });

  it('an administrator sees the admin entry', async () => {
    const wrapper = await mountBar({ admin: true });

    expect(adminEntry(wrapper).exists()).toBe(true);
    expect(adminEntry(wrapper).attributes('href')).toBe('/admin');
    expect(adminEntry(wrapper).attributes('aria-label')).toBe('Administration');
  });

  it('a user who is not an administrator does not', async () => {
    const wrapper = await mountBar({ admin: false });
    expect(adminEntry(wrapper).exists()).toBe(false);
  });

  it('a guest gets "Sign in" instead of the account menu, and no running indicator', async () => {
    const wrapper = await mountBar(undefined, '/repos/7');

    expect(accountMenu(wrapper).exists()).toBe(false);
    expect(wrapper.find('button.g-running').exists()).toBe(false);
    expect(adminEntry(wrapper).exists()).toBe(false);
    expect(getPipelineFeed).not.toHaveBeenCalled();
    expect(wrapper.find('button[aria-label="Theme"]').exists()).toBe(true);
    expect(signIn(wrapper)?.attributes('href')).toBe('/login');
  });

  it('"Sign in" remembers the page, so the user comes back to it', async () => {
    const wrapper = await mountBar(undefined, '/repos/7');

    await signIn(wrapper)!.trigger('click');
    await flushPromises();

    expect(useUserConfig().userConfig.value.redirectUrl).toBe('/repos/7');
    expect(router.currentRoute.value.name).toBe('login');
  });
});
