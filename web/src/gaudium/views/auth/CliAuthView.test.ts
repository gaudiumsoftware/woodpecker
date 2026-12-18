import { enableAutoUnmount, flushPromises, mount } from '@vue/test-utils';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createMemoryHistory, createRouter } from 'vue-router';

import { testI18n } from '../../ui/test-i18n';
import CliAuthView from './CliAuthView.vue';

const getToken = vi.fn<() => Promise<string>>();
vi.mock('~/compositions/useApiClient', () => ({ default: () => ({ getToken }) }));

const view = { template: '<div />' };
const router = createRouter({
  history: createMemoryHistory(),
  routes: [{ path: '/cli/auth', component: view }],
});

const fetchMock = vi.fn<(url: string, init: RequestInit) => Promise<{ json: () => Promise<unknown> }>>();
const alertMock = vi.fn();
const closeMock = vi.fn();

async function mountAuth(query: string) {
  await router.push(`/cli/auth${query}`);
  const wrapper = mount(CliAuthView, { global: { plugins: [router, testI18n] } });
  await flushPromises();
  return wrapper;
}

type Wrapper = Awaited<ReturnType<typeof mountAuth>>;
const button = (wrapper: Wrapper, text: string) => wrapper.findAll('button').find((b) => b.text() === text)!;

enableAutoUnmount(afterEach);

beforeEach(() => {
  vi.clearAllMocks();
  window.WOODPECKER_USER = { id: 1, login: 'alice', admin: false } as typeof window.WOODPECKER_USER;
  getToken.mockResolvedValue('secret-token');
  fetchMock.mockResolvedValue({ json: async () => ({ ok: 'true' }) });
  vi.stubGlobal('fetch', fetchMock);
  vi.stubGlobal('alert', alertMock);
  vi.spyOn(window, 'close').mockImplementation(closeMock);
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('cliAuthView', () => {
  it('shows what is being authorized: the account and the address made of the ip and port', async () => {
    const wrapper = await mountAuth('?port=4567&ip=127.0.0.1');

    expect(wrapper.get('h1').text()).toBe('Authorize woodpecker-cli?');
    expect(wrapper.text()).toContain('your account alice');
    expect(wrapper.get('.g-cli__address').text()).toBe('http://127.0.0.1:4567');
  });

  it('brackets an IPv6 loopback and falls back to localhost when only the port is given', async () => {
    expect((await mountAuth('?port=4567&ip=::1')).get('.g-cli__address').text()).toBe('http://[::1]:4567');
    expect((await mountAuth('?port=80')).get('.g-cli__address').text()).toBe('http://localhost:80');
  });

  it('sends the user token to the CLI on confirm and shows the success state', async () => {
    const wrapper = await mountAuth('?port=4567&ip=127.0.0.1');

    await button(wrapper, 'Authorize the CLI').trigger('click');
    await flushPromises();

    expect(fetchMock).toHaveBeenCalledWith('http://127.0.0.1:4567/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ token: 'secret-token' }),
    });
    expect(wrapper.get('h1').text()).toBe('Sign-in to CLI successful');
    expect(wrapper.text()).toContain('You can now close this tab and return to the CLI.');
  });

  it('shows the failed state and the upstream alert when the CLI refuses the token', async () => {
    fetchMock.mockResolvedValue({ json: async () => ({ ok: 'false' }) });
    const wrapper = await mountAuth('?port=4567&ip=127.0.0.1');

    await button(wrapper, 'Authorize the CLI').trigger('click');
    await flushPromises();

    expect(wrapper.get('h1').text()).toBe('Sign-in to CLI failed');
    expect(alertMock).toHaveBeenCalledWith('Sign-in to CLI failed');
  });

  it('shows the failed state when the CLI cannot be reached', async () => {
    fetchMock.mockRejectedValue(new TypeError('Failed to fetch'));
    const wrapper = await mountAuth('?port=4567&ip=127.0.0.1');

    await button(wrapper, 'Authorize the CLI').trigger('click');
    await flushPromises();

    expect(wrapper.get('h1').text()).toBe('Sign-in to CLI failed');
  });

  it('denies by sending an empty token, then shows the denied state and closes the tab', async () => {
    const wrapper = await mountAuth('?port=4567&ip=127.0.0.1');

    await button(wrapper, 'Deny').trigger('click');
    await flushPromises();

    expect(getToken).not.toHaveBeenCalled();
    expect(fetchMock).toHaveBeenCalledWith(
      'http://127.0.0.1:4567/token',
      expect.objectContaining({ body: '{"token":""}' }),
    );
    expect(wrapper.get('h1').text()).toBe('Sign-in to CLI denied');
    expect(closeMock).toHaveBeenCalled();
  });

  it.each([
    ['an address that is not loopback', '?port=4567&ip=10.0.0.5'],
    ['a port that is not a number', '?port=abc&ip=127.0.0.1'],
    ['no port', '?ip=127.0.0.1'],
  ])('never sends the token for %s', async (_case, query) => {
    const wrapper = await mountAuth(query);

    expect(wrapper.find('.g-cli__address').exists()).toBe(false);
    expect(wrapper.get('[role="alert"]').text()).toContain('no valid CLI address');
    expect(button(wrapper, 'Authorize the CLI').attributes('disabled')).toBeDefined();
    await button(wrapper, 'Authorize the CLI').trigger('click');
    await flushPromises();
    expect(fetchMock).not.toHaveBeenCalled();
    expect(getToken).not.toHaveBeenCalled();
  });
});
