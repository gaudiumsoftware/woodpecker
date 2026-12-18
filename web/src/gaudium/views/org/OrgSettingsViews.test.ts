import { mount } from '@vue/test-utils';
import { describe, expect, it } from 'vitest';
import { defineComponent, h, ref } from 'vue';

import type { Org } from '~/lib/api/types';

import AgentManager from '../../features/agents/AgentManager.vue';
import RegistryManager from '../../features/registries/RegistryManager.vue';
import SecretManager from '../../features/secrets/SecretManager.vue';
import { testI18n } from '../../ui/test-i18n';
import OrgAgentsView from './OrgAgentsView.vue';
import OrgRegistriesView from './OrgRegistriesView.vue';
import OrgSecretsView from './OrgSecretsView.vue';

const ORG = { id: 7, name: 'acme', is_user: false, require_org_agents: false } as Org;

const options = () => ({
  global: {
    plugins: [testI18n],
    stubs: { SecretManager: true, RegistryManager: true, AgentManager: true },
    provide: { org: ref(ORG) },
  },
});

describe('organization settings sections', () => {
  it('manages the secrets of the organization on the org scope', () => {
    const manager = mount(OrgSecretsView, options()).findComponent(SecretManager);

    expect(manager.props()).toMatchObject({
      scope: 'org',
      orgId: 7,
      description: 'Organization secrets can be used in the pipelines of all repositories owned by the organization.',
    });
  });

  it('manages the registries of the organization on the org scope', () => {
    const manager = mount(OrgRegistriesView, options()).findComponent(RegistryManager);

    expect(manager.props()).toMatchObject({
      scope: 'org',
      orgId: 7,
      description:
        'Organization registry credentials can be added to use private images for all pipelines of an organization.',
    });
  });

  it('manages the agents of the organization on the org scope, with its switch', () => {
    const manager = mount(OrgAgentsView, options()).findComponent(AgentManager);

    expect(manager.props()).toMatchObject({
      scope: 'org',
      orgId: 7,
      description: 'Agents registered for this organization.',
      org: ORG,
    });
  });

  it('keeps the organization of the wrapper up to date when the agents switch saves it', async () => {
    const org = ref(ORG);
    const saving = defineComponent({
      emits: ['update:org'],
      setup:
        (_, { emit }) =>
        () =>
          h('button', { onClick: () => emit('update:org', { ...ORG, require_org_agents: true }) }),
    });
    const wrapper = mount(OrgAgentsView, {
      global: { plugins: [testI18n], stubs: { AgentManager: saving }, provide: { org } },
    });

    await wrapper.get('button').trigger('click');

    expect(org.value.require_org_agents).toBe(true);
  });
});
