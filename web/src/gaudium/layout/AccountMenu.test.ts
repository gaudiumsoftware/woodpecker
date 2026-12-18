import { enableAutoUnmount, flushPromises, mount } from '@vue/test-utils';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createMemoryHistory, createRouter } from 'vue-router';

import type { User } from '~/lib/api/types';

import { testI18n } from '../ui/test-i18n';
import AccountMenu from './AccountMenu.vue';

const view = { template: '<div />' };
const router = createRouter({
  history: createMemoryHistory(),
  routes: [
    { path: '/repos', name: 'repos', component: view },
    { path: '/user', name: 'user', component: view },
    { path: '/user/cli-and-api', name: 'user-cli-and-api', component: view },
    { path: '/admin', name: 'admin-settings', component: view },
  ],
});

function signIn(user: Partial<User>) {
  window.WOODPECKER_USER = {
    id: 1,
    login: 'alice',
    admin: false,
    avatar_url: 'https://avatars.test/alice.png',
    ...user,
  } as User;
}

async function openMenu() {
  const wrapper = mount(AccountMenu, { global: { plugins: [router, testI18n] }, attachTo: document.body });
  await wrapper.get('button[aria-haspopup="menu"]').trigger('click');
  return wrapper;
}

type Wrapper = Awaited<ReturnType<typeof openMenu>>;
const items = (wrapper: Wrapper) => wrapper.findAll('[role="menuitem"]');
const item = (wrapper: Wrapper, label: string) => items(wrapper).find((i) => i.text() === label);

enableAutoUnmount(afterEach);

beforeEach(async () => {
  window.WOODPECKER_ROOT_PATH = undefined;
  window.WOODPECKER_ENABLE_SWAGGER = undefined;
  window.WOODPECKER_VERSION = '3.21.0';
  signIn({});
  await router.push('/repos');
});

afterEach(() => {
  window.WOODPECKER_USER = undefined;
  window.WOODPECKER_VERSION = undefined;
});

describe('accountMenu', () => {
  it('opens from the avatar, labeled for screen readers', async () => {
    const wrapper = await openMenu();
    const trigger = wrapper.get('button[aria-haspopup="menu"]');

    expect(trigger.attributes('aria-label')).toBe('Account menu');
    expect(trigger.attributes('aria-expanded')).toBe('true');
    expect(trigger.get('img').attributes('src')).toBe('https://avatars.test/alice.png');
    expect(wrapper.get('.g-account__head').text()).toContain('alice');
  });

  it('has the upstream navbar entries: account settings, docs and sign out', async () => {
    const wrapper = await openMenu();

    expect(items(wrapper).map((i) => i.text())).toEqual(['Your account', 'CLI and API', 'Documentation', 'Sign out']);
    expect(item(wrapper, 'Your account')!.attributes('href')).toBe('/user');
    expect(item(wrapper, 'CLI and API')!.attributes('href')).toBe('/user/cli-and-api');
    expect(item(wrapper, 'Documentation')!.attributes('href')).toBe('https://woodpecker-ci.org/');
    expect(item(wrapper, 'Documentation')!.attributes('target')).toBe('_blank');
  });

  it('sign out goes to the same address as the upstream sign-out button', async () => {
    window.WOODPECKER_ROOT_PATH = '/ci';
    const wrapper = await openMenu();

    expect(item(wrapper, 'Sign out')!.attributes('href')).toBe(
      `${window.location.protocol}//${window.location.host}/ci/logout`,
    );
  });

  it('shows the API link only when the server enables Swagger', async () => {
    window.WOODPECKER_ENABLE_SWAGGER = true;
    window.WOODPECKER_ROOT_PATH = '/ci';
    const wrapper = await openMenu();

    expect(item(wrapper, 'API')!.attributes('href')).toBe('/ci/swagger/index.html');
  });

  it('administrators also get the administration entry and their role', async () => {
    signIn({ admin: true });
    const wrapper = await openMenu();

    expect(item(wrapper, 'Administration')!.attributes('href')).toBe('/admin');
    expect(wrapper.get('.g-account__head').text()).toContain('Administrator');
  });

  it('shows the version, short for next builds', async () => {
    window.WOODPECKER_VERSION = 'next-ba33b167d0';
    const wrapper = await openMenu();

    const version = wrapper.get('.g-account__version');
    expect(version.text()).toBe('Woodpecker next');
    expect(version.attributes('title')).toBe('next-ba33b167d0');
  });

  it('guests get no menu', () => {
    window.WOODPECKER_USER = undefined;
    const wrapper = mount(AccountMenu, { global: { plugins: [router, testI18n] } });
    expect(wrapper.find('button').exists()).toBe(false);
  });

  it('choosing an item navigates and closes the menu', async () => {
    const wrapper = await openMenu();
    await item(wrapper, 'Your account')!.trigger('click');
    await flushPromises();

    expect(router.currentRoute.value.name).toBe('user');
    expect(wrapper.find('[role="menu"]').exists()).toBe(false);
  });

  it('keyboard: focus starts on the first item, arrows move, Esc closes and returns to the avatar', async () => {
    const wrapper = await openMenu();
    await flushPromises();
    expect(document.activeElement).toBe(items(wrapper)[0].element);

    await wrapper.get('[role="menu"]').trigger('keydown', { key: 'ArrowDown' });
    expect(document.activeElement).toBe(items(wrapper)[1].element);
    await wrapper.get('[role="menu"]').trigger('keydown', { key: 'ArrowUp' });
    await wrapper.get('[role="menu"]').trigger('keydown', { key: 'ArrowUp' });
    expect(document.activeElement).toBe(items(wrapper).at(-1)!.element);

    await wrapper.get('[role="menu"]').trigger('keydown', { key: 'Escape' });
    expect(wrapper.find('[role="menu"]').exists()).toBe(false);
    expect(document.activeElement).toBe(wrapper.get('button[aria-haspopup="menu"]').element);
  });
});
