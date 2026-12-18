import { mount } from '@vue/test-utils';
import { describe, expect, it } from 'vitest';

import RegistryManager from '../../features/registries/RegistryManager.vue';
import SecretManager from '../../features/secrets/SecretManager.vue';
import { testI18n } from '../../ui/test-i18n';
import AdminRegistriesView from './AdminRegistriesView.vue';
import AdminSecretsView from './AdminSecretsView.vue';

const global = { plugins: [testI18n], stubs: { SecretManager: true, RegistryManager: true } };

describe('adminSecretsView', () => {
  it('manages the global secrets, warning that every user can use them', () => {
    const manager = mount(AdminSecretsView, { global }).findComponent(SecretManager);

    expect(manager.props()).toMatchObject({
      scope: 'global',
      description: 'Global secrets can be used in the pipelines of all repositories.',
      warning: 'These secrets are available to all users.',
    });
  });
});

describe('adminRegistriesView', () => {
  it('manages the global registry credentials, warning that every user can use them', () => {
    const manager = mount(AdminRegistriesView, { global }).findComponent(RegistryManager);

    expect(manager.props()).toMatchObject({
      scope: 'global',
      description: 'Global registry credentials can be added to use private images for all pipelines.',
      warning: 'These registry credentials are available to all users.',
    });
  });
});
