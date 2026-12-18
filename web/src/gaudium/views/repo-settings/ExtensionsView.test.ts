import { enableAutoUnmount, flushPromises, mount } from '@vue/test-utils';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ref } from 'vue';
import { createMemoryHistory, createRouter } from 'vue-router';

import type { Repo } from '~/lib/api/types';

import { testI18n } from '../../ui/test-i18n';
import ExtensionsView from './ExtensionsView.vue';

const getSignaturePublicKey = vi.fn();
const updateRepo = vi.fn();
vi.mock('~/compositions/useApiClient', () => ({ default: () => ({ getSignaturePublicKey, updateRepo }) }));

const notify = vi.fn();
vi.mock('~/compositions/useNotifications', () => ({ default: () => ({ notify }) }));

const router = createRouter({
  history: createMemoryHistory(),
  routes: [{ path: '/', component: { template: '<div />' } }],
});

const PEM = '-----BEGIN PUBLIC KEY-----\nMCowBQYDK2VwAyEAsynthetic=\n-----END PUBLIC KEY-----';
const REPO = {
  id: 7,
  full_name: 'acme/app',
  config_extension_endpoint: 'https://ext.acme.test/config',
  config_extension_exclusive: true,
  config_extension_netrc: false,
  registry_extension_endpoint: '',
  registry_extension_netrc: false,
  secret_extension_endpoint: '',
  secret_extension_netrc: true,
} as Repo;

async function mountView() {
  const wrapper = mount(ExtensionsView, {
    global: { plugins: [router, testI18n], provide: { repo: ref(REPO) } },
    attachTo: document.body,
  });
  await flushPromises();
  return wrapper;
}

type Wrapper = Awaited<ReturnType<typeof mountView>>;
const input = (wrapper: Wrapper, field: string) => wrapper.find<HTMLInputElement>(`input[data-field="${field}"]`);
const check = (wrapper: Wrapper, field: string) => wrapper.find<HTMLInputElement>(`[data-field="${field}"] input`);

enableAutoUnmount(afterEach);

beforeEach(() => {
  vi.clearAllMocks();
  getSignaturePublicKey.mockResolvedValue(PEM);
  updateRepo.mockResolvedValue(undefined);
});

describe('extensionsView', () => {
  it('shows the public key for signatures of the server', async () => {
    const wrapper = await mountView();

    expect(getSignaturePublicKey).toHaveBeenCalled();
    expect(wrapper.findAll('.g-code__line').map((l) => l.text())).toEqual(PEM.split('\n'));
    expect(wrapper.text()).toContain('This public key should be used by your extensions');
  });

  it('fills the endpoints and options from the repository, with the upstream labels', async () => {
    const wrapper = await mountView();

    expect(input(wrapper, 'config_extension_endpoint').element.value).toBe('https://ext.acme.test/config');
    expect(input(wrapper, 'config_extension_endpoint').element.placeholder).toBe('e.g. https://example.com/api');
    expect(input(wrapper, 'registry_extension_endpoint').element.value).toBe('');
    expect(check(wrapper, 'config_extension_exclusive').element.checked).toBe(true);
    expect(check(wrapper, 'config_extension_netrc').element.checked).toBe(false);
    expect(check(wrapper, 'secret_extension_netrc').element.checked).toBe(true);
    for (const label of [
      'Config extension endpoint',
      'Exclusive',
      'If enabled, will skip all other ways of configuration fetching, including the forge.',
      'Registry extension endpoint',
      'Secret extension endpoint',
      'Include netrc credentials',
      'Send forge netrc credentials to the extension.',
    ]) {
      expect(wrapper.text()).toContain(label);
    }
  });

  it('saves the seven fields in one PATCH with the upstream toast', async () => {
    const wrapper = await mountView();

    await input(wrapper, 'registry_extension_endpoint').setValue('https://ext.acme.test/registry');
    await check(wrapper, 'registry_extension_netrc').setValue(true);
    await check(wrapper, 'config_extension_exclusive').setValue(false);
    await wrapper.find('form').trigger('submit');
    await flushPromises();

    expect(updateRepo).toHaveBeenCalledWith(7, {
      config_extension_endpoint: 'https://ext.acme.test/config',
      config_extension_exclusive: false,
      config_extension_netrc: false,
      registry_extension_endpoint: 'https://ext.acme.test/registry',
      registry_extension_netrc: true,
      secret_extension_endpoint: '',
      secret_extension_netrc: true,
    });
    expect(notify).toHaveBeenCalledWith({ title: 'Extensions configuration saved', type: 'success' });
  });

  it('shows no success toast when the save fails', async () => {
    updateRepo.mockRejectedValue(new Error('Bad Request'));
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const wrapper = await mountView();

    await wrapper.find('form').trigger('submit');
    await flushPromises();

    expect(notify).not.toHaveBeenCalled();
  });
});
