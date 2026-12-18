import { mount } from '@vue/test-utils';
import { describe, expect, it, vi } from 'vitest';
import { ref } from 'vue';

import type { Repo } from '~/lib/api/types';

import CronManager from '../../features/crons/CronManager.vue';
import { testI18n } from '../../ui/test-i18n';
import CronsView from './CronsView.vue';
import { RELOAD_SETTINGS_COUNTS } from './settings-counts';

const REPO = { id: 7, org_id: 3, full_name: 'acme/app', default_branch: 'main' } as Repo;

describe('cronsView', () => {
  it('manages the crons of the repository and recounts after a change', async () => {
    const reload = vi.fn();
    const wrapper = mount(CronsView, {
      global: {
        plugins: [testI18n],
        provide: { repo: ref(REPO), [RELOAD_SETTINGS_COUNTS as symbol]: reload },
        stubs: { CronManager: true },
      },
    });
    const manager = wrapper.findComponent(CronManager);

    expect(manager.props('repo')).toEqual(REPO);
    await (manager.vm as unknown as { $emit: (event: 'changed') => Promise<void> }).$emit('changed');
    expect(reload).toHaveBeenCalledTimes(1);
  });
});
