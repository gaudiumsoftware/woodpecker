import { enableAutoUnmount, flushPromises, mount } from '@vue/test-utils';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { defineComponent, h, ref } from 'vue';
import type { Ref } from 'vue';
import { createMemoryHistory, createRouter } from 'vue-router';

import type { Forge } from '~/lib/api/types';

import { testI18n } from '../../ui/test-i18n';
import ForgeForm from './ForgeForm.vue';

const router = createRouter({
  history: createMemoryHistory(),
  routes: [
    { path: '/', component: { template: '<div />' } },
    { path: '/admin/forges', name: 'admin-settings-forges', component: { template: '<div />' } },
  ],
});

let forge: Ref<Partial<Forge>>;
const onSubmit = vi.fn();

function mountForm(initial: Partial<Forge>, isNew = false) {
  forge = ref(initial);
  const host = defineComponent({
    setup: () => () =>
      h(ForgeForm, {
        forge: forge.value,
        'onUpdate:forge': (value: Partial<Forge>) => {
          forge.value = value;
        },
        isNew,
        onSubmit,
      }),
  });
  return mount(host, { global: { plugins: [router, testI18n] }, attachTo: document.body });
}

type Wrapper = ReturnType<typeof mountForm>;
const has = (wrapper: Wrapper, field: string) => wrapper.find(`[data-field="${field}"]`).exists();
const visible = (wrapper: Wrapper, field: string) =>
  has(wrapper, field) && wrapper.find(`[data-field="${field}"]`).isVisible();

async function pickType(wrapper: Wrapper, label: string) {
  const card = wrapper.findAll('.g-radios__card').find((c) => c.text() === label)!;
  await card.find('input').setValue(true);
}

async function openAdvanced(wrapper: Wrapper) {
  await wrapper.find('[data-action="advanced"]').trigger('click');
}

enableAutoUnmount(afterEach);

describe('forgeForm', () => {
  it('starts a new forge as GitHub on github.com, with the OAuth client and the developer settings link', async () => {
    const wrapper = mountForm({}, true);
    await flushPromises();

    expect(forge.value).toMatchObject({ type: 'github', url: 'github.com' });
    expect(wrapper.find<HTMLInputElement>('[data-field="url"]').element.value).toBe('github.com');
    expect(has(wrapper, 'client')).toBe(true);
    expect(wrapper.find<HTMLInputElement>('[data-field="client_secret"]').element.required).toBe(true);
    expect(has(wrapper, 'executable')).toBe(false);
    expect(wrapper.find('[data-link="developer-settings"]').attributes('href')).toBe(
      'https://github.com/settings/applications/new',
    );
    expect(wrapper.find('[data-field="redirect"]').text()).toContain(`${window.location.origin}/authorize`);
    expect(wrapper.find('[data-action="submit"]').text()).toBe('Add');
  });

  it('changes the fields with the type', async () => {
    const wrapper = mountForm({}, true);
    await openAdvanced(wrapper);

    // GitHub: merge ref and public only in the advanced options.
    expect(visible(wrapper, 'merge-ref')).toBe(true);
    expect(visible(wrapper, 'public-only')).toBe(true);
    expect(has(wrapper, 'git-username')).toBe(false);

    await pickType(wrapper, 'GitLab');
    expect(forge.value.url).toBe('gitlab.com');
    expect(has(wrapper, 'merge-ref')).toBe(false);
    expect(visible(wrapper, 'oauth_host')).toBe(true);
    expect(wrapper.find('[data-link="developer-settings"]').attributes('href')).toBe(
      'https://gitlab.com/-/user_settings/applications',
    );

    await pickType(wrapper, 'Bitbucket Data Center');
    expect(forge.value.url).toBe('');
    expect(visible(wrapper, 'git-username')).toBe(true);
    expect(visible(wrapper, 'git-password')).toBe(true);

    // Bitbucket: no URL and no advanced options.
    await pickType(wrapper, 'Bitbucket');
    expect(forge.value.url).toBe('bitbucket.org');
    expect(has(wrapper, 'url')).toBe(false);
    expect(wrapper.find('[data-action="advanced"]').exists()).toBe(false);
    expect(has(wrapper, 'client')).toBe(true);

    // Addon: the executable instead of the OAuth client, and no developer settings link.
    await pickType(wrapper, 'Addon');
    expect(has(wrapper, 'executable')).toBe(true);
    expect(has(wrapper, 'client')).toBe(false);
    expect(has(wrapper, 'client_secret')).toBe(false);
    expect(wrapper.find('[data-link="developer-settings"]').exists()).toBe(false);
  });

  it('keeps a typed URL when the type changes', async () => {
    const wrapper = mountForm({}, true);
    await wrapper.find('[data-field="url"]').setValue('git.acme.test');

    await pickType(wrapper, 'Gitea');

    expect(forge.value).toMatchObject({ type: 'gitea', url: 'git.acme.test' });
    expect(wrapper.find('[data-link="developer-settings"]').attributes('href')).toBe(
      'https://git.acme.test/user/settings/applications',
    );
  });

  it('puts the type-specific fields in the additional_options map', async () => {
    const wrapper = mountForm({}, true);
    await openAdvanced(wrapper);
    await wrapper.find('[data-field="merge-ref"] input').setValue(true);
    await wrapper.find('[data-field="public-only"] input').setValue(true);
    expect(forge.value.additional_options).toEqual({ 'merge-ref': true, 'public-only': true });

    await pickType(wrapper, 'Bitbucket Data Center');
    await wrapper.find('[data-field="git-username"]').setValue('ci-bot');
    await wrapper.find('[data-field="git-password"]').setValue('s3cret');
    expect(forge.value.additional_options).toMatchObject({ 'git-username': 'ci-bot', 'git-password': 's3cret' });

    await pickType(wrapper, 'Addon');
    await wrapper.find('[data-field="executable"]').setValue('/usr/local/bin/forge-addon');
    expect(forge.value.additional_options).toMatchObject({ executable: '/usr/local/bin/forge-addon' });
  });

  it('adds the URL scheme, drops an OAuth host equal to the URL and keeps a typed organization on submit', async () => {
    const wrapper = mountForm({}, true);
    await wrapper.find('[data-field="client"]').setValue('client-id');
    await wrapper.find('[data-field="client_secret"]').setValue('client-secret');
    await openAdvanced(wrapper);
    await wrapper.find('[data-field="oauth_host"]').setValue('https://github.com');
    const orgInput = wrapper.find<HTMLInputElement>('[data-section="advanced"] input[placeholder="Organization name"]');
    await orgInput.setValue('acme');
    await wrapper.find('[data-field="skip_verify"] input').setValue(true);

    await wrapper.find('form').trigger('submit');

    expect(onSubmit).toHaveBeenCalledOnce();
    expect(forge.value).toMatchObject({
      type: 'github',
      url: 'https://github.com',
      oauth_host: '',
      client: 'client-id',
      oauth_client_secret: 'client-secret',
      orgs: ['acme'],
      skip_verify: true,
    });
  });

  it('gives the OAuth host a scheme when it differs from the URL', async () => {
    const wrapper = mountForm({ type: 'gitea', url: 'http://git.acme.test', oauth_host: 'auth.acme.test' });

    await wrapper.find('form').trigger('submit');

    expect(forge.value).toMatchObject({ url: 'http://git.acme.test', oauth_host: 'https://auth.acme.test' });
  });

  it('warns that the primary forge comes from the environment, and keeps the secret when left empty', () => {
    const wrapper = mountForm({ id: 1, type: 'github', url: 'https://github.com', client: 'abc' });

    expect(wrapper.find('[data-note="primary"]').text()).toContain('managed by environment variables');
    const secret = wrapper.find<HTMLInputElement>('[data-field="client_secret"]').element;
    expect(secret.required).toBe(false);
    expect(secret.placeholder).toBe('Leave empty to keep current value');
    expect(wrapper.find('[data-action="submit"]').text()).toBe('Save');
  });

  it('has no warning on another forge, and Cancel goes back to the list', () => {
    const wrapper = mountForm({ id: 2, type: 'gitea', url: 'https://git.acme.test' });

    expect(wrapper.find('[data-note="primary"]').exists()).toBe(false);
    expect(wrapper.find('[data-action="cancel"]').attributes('href')).toBe('/admin/forges');
  });
});
