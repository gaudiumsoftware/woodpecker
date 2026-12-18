import { mount } from '@vue/test-utils';
import { describe, expect, it } from 'vitest';
import { ref } from 'vue';

import type { Repo } from '~/lib/api/types';

import RegistryManager from '../../features/registries/RegistryManager.vue';
import { testI18n } from '../../ui/test-i18n';
import RegistriesView from './RegistriesView.vue';

const REPO = { id: 7, org_id: 3, full_name: 'acme/app' } as Repo;

describe('registriesView', () => {
  it('manages the registries of the repository and its organization, with the upstream title', () => {
    const wrapper = mount(RegistriesView, {
      global: { plugins: [testI18n], provide: { repo: ref(REPO) }, stubs: { RegistryManager: true } },
    });

    expect(wrapper.findComponent(RegistryManager).props()).toMatchObject({
      scope: 'repo',
      repoId: 7,
      orgId: 3,
      title: 'Registry credentials',
      description: 'Registry credentials can be added to use private images for pipelines.',
    });
  });
});
