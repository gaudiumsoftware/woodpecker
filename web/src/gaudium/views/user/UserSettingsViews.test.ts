import { mount } from '@vue/test-utils';
import { describe, expect, it, vi } from 'vitest';

import RegistryManager from '../../features/registries/RegistryManager.vue';
import SecretManager from '../../features/secrets/SecretManager.vue';
import { testI18n } from '../../ui/test-i18n';
import UserRegistriesView from './UserRegistriesView.vue';
import UserSecretsView from './UserSecretsView.vue';

vi.mock('~/compositions/useAuthentication', () => ({
  default: () => ({ user: { id: 1, login: 'alice', org_id: 12 } }),
}));

const options = { global: { plugins: [testI18n], stubs: { SecretManager: true, RegistryManager: true } } };

describe('account secrets and registries', () => {
  it('manages the secrets of the user’s personal organization on the user scope', () => {
    const manager = mount(UserSecretsView, options).findComponent(SecretManager);

    expect(manager.props()).toMatchObject({
      scope: 'user',
      orgId: 12,
      description: 'User secrets can be used in the pipelines of all repositories owned by the user.',
    });
  });

  it('manages the registries of the user’s personal organization on the user scope', () => {
    const manager = mount(UserRegistriesView, options).findComponent(RegistryManager);

    expect(manager.props()).toMatchObject({
      scope: 'user',
      orgId: 12,
      description: 'User registry credentials can be added to use private images for all personal pipelines.',
    });
  });
});
