import { mount } from '@vue/test-utils';
import { describe, expect, it, vi } from 'vitest';
import { ref } from 'vue';

import type { Repo } from '~/lib/api/types';

import SecretManager from '../../features/secrets/SecretManager.vue';
import { testI18n } from '../../ui/test-i18n';
import SecretsView from './SecretsView.vue';
import { RELOAD_SETTINGS_COUNTS } from './settings-counts';

const REPO = { id: 7, org_id: 3, full_name: 'acme/app' } as Repo;

describe('secretsView', () => {
  it('manages the secrets of the repository and its organization, and recounts after a change', async () => {
    const reload = vi.fn();
    const wrapper = mount(SecretsView, {
      global: {
        plugins: [testI18n],
        provide: { repo: ref(REPO), [RELOAD_SETTINGS_COUNTS as symbol]: reload },
        stubs: { SecretManager: true },
      },
    });
    const manager = wrapper.findComponent(SecretManager);

    expect(manager.props()).toMatchObject({
      scope: 'repo',
      repoId: 7,
      orgId: 3,
      description: 'Secrets can be used in all pipelines of this repository.',
    });
    await (manager.vm as unknown as { $emit: (event: 'changed') => Promise<void> }).$emit('changed');
    expect(reload).toHaveBeenCalledTimes(1);
  });
});
