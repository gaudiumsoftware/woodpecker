import { enableAutoUnmount, flushPromises, mount } from '@vue/test-utils';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createMemoryHistory, createRouter } from 'vue-router';

import { testI18n } from '../../ui/test-i18n';
import UserCliApiView from './UserCliApiView.vue';

const getToken = vi.fn<() => Promise<string>>();
const resetToken = vi.fn<() => Promise<string>>();
vi.mock('~/compositions/useApiClient', () => ({ default: () => ({ getToken, resetToken }) }));

const config = vi.hoisted(() => ({ rootPath: '/ci', enableSwagger: true }));
vi.mock('~/compositions/useConfig', () => ({ default: () => config }));

const router = createRouter({
  history: createMemoryHistory(),
  routes: [{ path: '/', component: { template: '<div />' } }],
});

const TOKEN = 'eyJhbGciOiJIUzI1NiJ9.synthetic.token';
const ADDRESS = `${window.location.protocol}//${window.location.host}/ci`;
const writeText = vi.fn<(text: string) => Promise<void>>();

async function mountCli() {
  const wrapper = mount(UserCliApiView, { global: { plugins: [router, testI18n] }, attachTo: document.body });
  await flushPromises();
  return wrapper;
}

type Wrapper = Awaited<ReturnType<typeof mountCli>>;
const code = (wrapper: Wrapper, section: string) =>
  wrapper
    .findAll(`[data-section="${section}"] .g-code__line`)
    .map((line) => line.text())
    .join('\n');

enableAutoUnmount(afterEach);

beforeEach(() => {
  vi.clearAllMocks();
  config.enableSwagger = true;
  getToken.mockResolvedValue(TOKEN);
  resetToken.mockResolvedValue('new');
  writeText.mockResolvedValue(undefined);
  vi.stubGlobal('navigator', { ...navigator, clipboard: { writeText } });
  vi.stubGlobal('location', { ...window.location, href: 'http://localhost/user/cli-and-api' });
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('userCliApiView', () => {
  it('loads the personal token with the upstream call, hidden until asked', async () => {
    const wrapper = await mountCli();

    expect(getToken).toHaveBeenCalledTimes(1);
    expect(wrapper.get('[data-field="token"]').text()).not.toContain(TOKEN);

    await wrapper.get('[data-action="reveal"]').trigger('click');
    expect(wrapper.get('[data-field="token"]').text()).toBe(TOKEN);
    expect(wrapper.get('[data-action="reveal"]').attributes('aria-pressed')).toBe('true');

    await wrapper.get('[data-action="reveal"]').trigger('click');
    expect(wrapper.get('[data-field="token"]').text()).not.toContain(TOKEN);
  });

  it('copies the whole token, even while hidden', async () => {
    const wrapper = await mountCli();

    await wrapper.get('[data-action="copy"]').trigger('click');
    await flushPromises();

    expect(writeText).toHaveBeenCalledWith(TOKEN);
    expect(wrapper.get('[data-action="copy"]').text()).toBe('Copied');
  });

  it('builds the CLI and API examples on the server address from the config', async () => {
    const wrapper = await mountCli();

    expect(code(wrapper, 'cli')).toBe(`woodpecker-cli setup --server ${ADDRESS}`);
    expect(code(wrapper, 'api')).toBe(
      [
        `export WOODPECKER_SERVER="${ADDRESS}"`,
        'export WOODPECKER_TOKEN="YOUR_TOKEN"',
        '',
        // eslint-disable-next-line no-template-curly-in-string
        'curl -i -H "Authorization: Bearer ${WOODPECKER_TOKEN}" "${WOODPECKER_SERVER}/api/user"',
      ].join('\n'),
    );

    await wrapper.get('[data-action="reveal"]').trigger('click');
    expect(code(wrapper, 'api')).toContain(`export WOODPECKER_TOKEN="${TOKEN}"`);
  });

  it('links to the CLI download and, when the server enables it, to the Swagger UI', async () => {
    const wrapper = await mountCli();

    const download = wrapper.get('[data-action="download"]');
    expect(download.attributes('href')).toBe('https://github.com/woodpecker-ci/woodpecker/releases');
    expect(download.attributes('target')).toBe('_blank');
    expect(wrapper.get('[data-action="swagger"]').attributes('href')).toBe(`${ADDRESS}/swagger/index.html`);
  });

  it('has no Swagger link when the server does not enable it', async () => {
    config.enableSwagger = false;
    const wrapper = await mountCli();

    expect(wrapper.find('[data-action="swagger"]').exists()).toBe(false);
  });

  it('asks before resetting the token, and cancelling keeps it', async () => {
    const wrapper = await mountCli();

    await wrapper.get('[data-action="reset"]').trigger('click');
    expect(document.body.textContent).toContain('Generate a new token?');
    expect(resetToken).not.toHaveBeenCalled();

    (document.querySelector('[data-confirm="cancel"]') as HTMLButtonElement).click();
    await flushPromises();

    expect(resetToken).not.toHaveBeenCalled();
    expect(window.location.href).toBe('http://localhost/user/cli-and-api');
  });

  it('resets the token with the upstream call once confirmed, then signs out', async () => {
    const wrapper = await mountCli();

    await wrapper.get('[data-action="reset"]').trigger('click');
    (document.querySelector('[data-confirm="ok"]') as HTMLButtonElement).click();
    await flushPromises();

    expect(resetToken).toHaveBeenCalledTimes(1);
    expect(window.location.href).toBe(`${ADDRESS}/logout`);
  });
});
