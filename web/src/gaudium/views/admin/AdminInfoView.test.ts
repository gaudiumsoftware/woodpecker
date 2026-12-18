import { enableAutoUnmount, flushPromises, mount } from '@vue/test-utils';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { testI18n } from '../../ui/test-i18n';
import upstream from '../../upstream.json';
import AdminInfoView from './AdminInfoView.vue';

vi.mock('~/compositions/useConfig', () => ({ default: () => ({ version: '3.21.0-g7' }) }));

const useVersion = vi.hoisted(() => vi.fn());
vi.mock('~/compositions/useVersion', () => ({ useVersion }));

const fetchSpy = vi.fn();

async function mountInfo() {
  const wrapper = mount(AdminInfoView, { global: { plugins: [testI18n], stubs: { WoodpeckerLogo: true } } });
  await flushPromises();
  return wrapper;
}

enableAutoUnmount(afterEach);

beforeEach(() => {
  vi.clearAllMocks();
  vi.stubGlobal('fetch', fetchSpy);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('adminInfoView', () => {
  it('shows the running version from the server config', async () => {
    const wrapper = await mountInfo();

    expect(wrapper.find('h1').text()).toBe('Info');
    expect(wrapper.find('[data-info="version"]').text()).toBe('You are running Woodpecker 3.21.0-g7');
  });

  it('shows the upstream commit and date of the last sync, linked to the upstream commit', async () => {
    const wrapper = await mountInfo();
    const line = wrapper.find('[data-info="upstream"]');
    const link = line.find('a');

    expect(upstream.commit).toMatch(/^[0-9a-f]{7,}$/);
    expect(line.text()).toContain(`upstream ${upstream.commit}, synced on`);
    expect(link.attributes('href')).toBe(`https://github.com/woodpecker-ci/woodpecker/commit/${upstream.commit}`);
    expect(link.attributes('target')).toBe('_blank');
    expect(line.find('time').attributes('datetime')).toBe(upstream.date);
  });

  it('never checks for upstream updates nor asks woodpecker-ci.org, and shows no update notice', async () => {
    const wrapper = await mountInfo();

    expect(useVersion).not.toHaveBeenCalled();
    expect(fetchSpy).not.toHaveBeenCalled();
    expect(wrapper.text()).not.toContain('Please update');
    expect(wrapper.html()).not.toContain('woodpecker-ci.org');
  });
});
