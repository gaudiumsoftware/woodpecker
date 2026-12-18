import { mount } from '@vue/test-utils';
import { describe, expect, it, vi } from 'vitest';

import AgentManager from '../../features/agents/AgentManager.vue';
import { testI18n } from '../../ui/test-i18n';
import { RELOAD_ADMIN_COUNTS } from './admin-counts';
import AdminAgentsView from './AdminAgentsView.vue';

describe('adminAgentsView', () => {
  it('manages every agent of the server on the admin scope', () => {
    const manager = mount(AdminAgentsView, {
      global: { plugins: [testI18n], stubs: { AgentManager: true } },
    }).findComponent(AgentManager);

    expect(manager.props()).toMatchObject({ scope: 'admin', description: 'Agents registered on this server.' });
  });

  it('recounts the side menu after a change', async () => {
    const reload = vi.fn();
    const changing = { template: `<button @click="$emit('changed')" />`, emits: ['changed'] };
    const wrapper = mount(AdminAgentsView, {
      global: { plugins: [testI18n], stubs: { AgentManager: changing }, provide: { [RELOAD_ADMIN_COUNTS]: reload } },
    });

    await wrapper.find('button').trigger('click');

    expect(reload).toHaveBeenCalledOnce();
  });
});
