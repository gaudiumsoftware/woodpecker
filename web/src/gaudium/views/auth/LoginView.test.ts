import { enableAutoUnmount, flushPromises, mount } from '@vue/test-utils';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createMemoryHistory, createRouter } from 'vue-router';

import useUserConfig from '~/compositions/useUserConfig';
import type { Forge } from '~/lib/api/types';

import { testI18n } from '../../ui/test-i18n';
import LoginView from './LoginView.vue';

const getForges = vi.fn<() => Promise<Forge[] | null>>();
vi.mock('~/compositions/useApiClient', () => ({ default: () => ({ getForges }) }));

const view = { template: '<div />' };
const router = createRouter({
  history: createMemoryHistory(),
  routes: [{ path: '/login', name: 'login', component: view }],
});

const FORGES = [
  { id: 1, type: 'github', url: 'https://github.com' },
  { id: 2, type: 'gitea', url: 'https://git.example.org', name: 'Acme Git' },
] as Forge[];

async function mountLogin(path = '/login') {
  await router.push(path);
  const wrapper = mount(LoginView, { global: { plugins: [router, testI18n], stubs: { ThemeSwitch: true } } });
  await flushPromises();
  return wrapper;
}

const forgeButtons = (wrapper: Awaited<ReturnType<typeof mountLogin>>) => wrapper.findAll('button.g-auth__forge');

enableAutoUnmount(afterEach);

beforeEach(() => {
  getForges.mockResolvedValue(FORGES);
  window.WOODPECKER_ROOT_PATH = '';
  useUserConfig().setUserConfig('redirectUrl', '');
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('loginView', () => {
  it('offers one button per configured forge, named like the upstream screen', async () => {
    const wrapper = await mountLogin();

    expect(forgeButtons(wrapper).map((b) => b.text())).toEqual(['Sign in with github.com', 'Sign in with Acme Git']);
    expect(wrapper.find('[role="alert"]').exists()).toBe(false);
  });

  it('sends the browser to the upstream login URL of the clicked forge', async () => {
    const location = { href: '' };
    vi.stubGlobal('location', location);
    const wrapper = await mountLogin();

    await forgeButtons(wrapper)[1].trigger('click');

    expect(location.href).toBe('/authorize?forge_id=2');
  });

  it('shows the message of a known error code from the server', async () => {
    const wrapper = await mountLogin('/login?error=org_access_denied');

    const alert = wrapper.get('[role="alert"]');
    expect(alert.get('.g-auth__error-message').text()).toBe('You are not allowed to access this organization');
    expect(alert.get('.g-auth__error-code').text()).toBe('org_access_denied');
  });

  it('shows an unknown error code as it came, with its description and link', async () => {
    const wrapper = await mountLogin(
      '/login?error=weird_failure&error_description=Try%20again&error_uri=https%3A%2F%2Fforge.example%2Fhelp',
    );

    const alert = wrapper.get('[role="alert"]');
    expect(alert.get('.g-auth__error-message').text()).toBe('weird_failure');
    expect(alert.get('.g-auth__error-detail').text()).toBe('Try again');
    expect(alert.get('a').attributes('href')).toBe('https://forge.example/help');
  });

  it('keeps an app-relative ?url= to return there after the sign-in, and ignores another site', async () => {
    await mountLogin('/login?url=%2Frepos%2F7');
    expect(useUserConfig().userConfig.value.redirectUrl).toBe('/repos/7');

    useUserConfig().setUserConfig('redirectUrl', '');
    await mountLogin('/login?url=%2F%2Fevil.example');
    expect(useUserConfig().userConfig.value.redirectUrl).toBe('');
  });
});
