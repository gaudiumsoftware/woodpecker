import { enableAutoUnmount, flushPromises, mount } from '@vue/test-utils';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type { Forge, User } from '~/lib/api/types';

import GTable from '../../ui/GTable.vue';
import { testI18n } from '../../ui/test-i18n';
import { RELOAD_ADMIN_COUNTS } from './admin-counts';
import AdminUsersView from './AdminUsersView.vue';

const api = {
  getForges: vi.fn(),
  getUsers: vi.fn(),
  createUser: vi.fn(),
  updateUser: vi.fn(),
  deleteUser: vi.fn(),
};
vi.mock('~/compositions/useApiClient', () => ({ default: () => api }));

const notify = vi.fn();
vi.mock('~/compositions/useNotifications', () => ({ default: () => ({ notify }) }));

const FORGES: Forge[] = [
  { id: 1, type: 'github', url: 'https://github.com' },
  { id: 2, type: 'gitlab', url: 'https://gitlab.example.com' },
];

function user(id: number, login: string, extra: Partial<User> = {}): User {
  return {
    id,
    login,
    forge_id: 1,
    forge_remote_id: '',
    email: `${login}@example.com`,
    avatar_url: '',
    admin: false,
    admin_env: false,
    ...extra,
  } as User;
}

const reloadCounts = vi.fn();

async function mountUsers() {
  const wrapper = mount(AdminUsersView, {
    global: { plugins: [testI18n], provide: { [RELOAD_ADMIN_COUNTS as symbol]: reloadCounts } },
    attachTo: document.body,
  });
  await flushPromises();
  return wrapper;
}

type Wrapper = Awaited<ReturnType<typeof mountUsers>>;
const rows = (wrapper: Wrapper) => wrapper.findAll('tbody tr').filter((r) => !r.find('.g-table__empty').exists());
const dialog = () => document.querySelector<HTMLElement>('[role="dialog"]');
const inDialog = <T extends Element = HTMLElement>(selector: string) => dialog()?.querySelector<T>(selector) ?? null;

async function type(selector: string, value: string) {
  const field = inDialog<HTMLInputElement>(selector)!;
  field.value = value;
  field.dispatchEvent(new Event('input'));
  await flushPromises();
}

async function submitForm() {
  inDialog<HTMLFormElement>('form')!.dispatchEvent(new Event('submit', { cancelable: true }));
  await flushPromises();
}

enableAutoUnmount(afterEach);

beforeEach(() => {
  vi.clearAllMocks();
  api.getForges.mockResolvedValue(FORGES);
  api.getUsers.mockResolvedValue([
    user(1, 'alice', { admin: true, avatar_url: 'https://example.com/alice.png' }),
    user(2, 'bob', { admin: true, admin_env: true, forge_id: 2 }),
    user(3, 'carol', { admin_env: true, admin_revoked: true }),
    user(4, 'dave', { forge_id: 9 }),
  ]);
  api.createUser.mockImplementation(async (u: Partial<User>) => ({ ...u, id: 10 }));
  api.updateUser.mockResolvedValue(undefined);
  api.deleteUser.mockResolvedValue(undefined);
});

describe('adminUsersView', () => {
  it('lists each user with avatar, login, forge and one admin badge', async () => {
    const wrapper = await mountUsers();
    const [alice, bob, carol, dave] = rows(wrapper);

    expect(wrapper.find('h1').text()).toBe('Users');
    expect(wrapper.text()).toContain('Users registered for this server.');
    expect(wrapper.findAll('th').map((th) => th.text())).toEqual(['User', 'Forge', '']);
    expect(api.getForges).toHaveBeenCalledWith({ page: 1 });
    expect(api.getUsers).toHaveBeenCalledWith({ page: 1 });

    expect(alice.find('img').attributes('src')).toBe('https://example.com/alice.png');
    expect(bob.find('img').exists()).toBe(false);
    expect(alice.find('[data-badge="admin"]').text()).toBe('Admin');
    expect(bob.find('[data-badge="admin"]').text()).toBe('Admin (env)');
    expect(bob.find('[data-badge="admin"]').attributes('title')).toBe(
      'Admin because the user is listed in WOODPECKER_ADMIN.',
    );
    expect(carol.find('[data-badge="admin"]').text()).toBe('Admin temporarily revoked');
    expect(dave.find('[data-badge="admin"]').exists()).toBe(false);

    expect(alice.find('[data-cell="forge"]').text()).toBe('github.com');
    expect(bob.find('[data-cell="forge"]').text()).toBe('gitlab.example.com');
    expect(dave.find('[data-cell="forge"]').exists()).toBe(false);

    expect(alice.find('[data-action="edit"]').attributes('aria-label')).toBe('Edit user');
    expect(alice.find('[data-action="delete"]').attributes('aria-label')).toBe('Delete user');
  });

  it('says when there are no users', async () => {
    api.getUsers.mockResolvedValue([]);
    const wrapper = await mountUsers();

    expect(wrapper.find('.g-table__empty').text()).toBe('There are no users yet.');
  });

  it('loads the next page at the end of the list', async () => {
    api.getUsers.mockImplementation(async ({ page }: { page: number }) =>
      Array.from({ length: page === 1 ? 50 : 2 }, (_, i) => user(page * 100 + i, `user-${page}-${i}`)),
    );
    const wrapper = await mountUsers();

    (wrapper.findComponent(GTable).vm as unknown as { $emit: (event: 'loadMore') => void }).$emit('loadMore');
    await flushPromises();

    expect(api.getUsers).toHaveBeenCalledWith({ page: 2 });
    expect(rows(wrapper)).toHaveLength(52);
  });

  it('adds a user with login, forge, email, avatar and admin flag', async () => {
    const wrapper = await mountUsers();

    await wrapper.find('[data-action="add"]').trigger('click');
    expect(dialog()?.textContent).toContain('Add user');
    expect(inDialog<HTMLSelectElement>('[data-field="forge"]')!.value).toBe('1');
    expect([...inDialog<HTMLSelectElement>('[data-field="forge"]')!.options].map((o) => o.text)).toEqual([
      'github.com',
      'gitlab.example.com',
    ]);
    expect(inDialog('[data-note="admin-env"]')).toBeNull();

    await type('[data-field="login"]', 'erin');
    const forge = inDialog<HTMLSelectElement>('[data-field="forge"]')!;
    forge.value = '2';
    forge.dispatchEvent(new Event('change'));
    await type('[data-field="email"]', 'erin@example.com');
    await type('[data-field="avatar"]', 'https://example.com/erin.png');
    expect(inDialog<HTMLImageElement>('[data-field="avatar-preview"]')!.getAttribute('src')).toBe(
      'https://example.com/erin.png',
    );
    inDialog<HTMLInputElement>('[data-field="admin"] input')!.click();
    await submitForm();

    expect(api.createUser).toHaveBeenCalledWith({
      login: 'erin',
      forge_id: 2,
      email: 'erin@example.com',
      avatar_url: 'https://example.com/erin.png',
      admin: true,
    });
    expect(notify).toHaveBeenCalledWith({ title: 'User created', type: 'success' });
    expect(dialog()).toBeNull();
    expect(api.getUsers).toHaveBeenCalledTimes(2);
    expect(reloadCounts).toHaveBeenCalledTimes(1);
  });

  it('edits a user with the login locked and the forge shown, warning about WOODPECKER_ADMIN', async () => {
    const wrapper = await mountUsers();

    await rows(wrapper)[1].find('[data-action="edit"]').trigger('click');
    expect(dialog()?.textContent).toContain('Edit bob');
    expect(inDialog<HTMLInputElement>('[data-field="login"]')!.disabled).toBe(true);
    expect(inDialog<HTMLInputElement>('[data-field="forge"]')!.disabled).toBe(true);
    expect(inDialog<HTMLInputElement>('[data-field="forge"]')!.value).toBe('gitlab.example.com');
    expect(inDialog('[data-note="admin-env"]')?.textContent).toContain('WOODPECKER_ADMIN');
    expect(inDialog<HTMLInputElement>('[data-field="admin"] input')!.checked).toBe(true);

    inDialog<HTMLInputElement>('[data-field="admin"] input')!.click();
    await type('[data-field="email"]', 'bob@example.org');
    await submitForm();

    expect(api.updateUser).toHaveBeenCalledWith(
      expect.objectContaining({ id: 2, login: 'bob', email: 'bob@example.org', admin: false }),
    );
    expect(notify).toHaveBeenCalledWith({ title: 'User saved', type: 'success' });
    expect(dialog()).toBeNull();
    expect(reloadCounts).not.toHaveBeenCalled();
  });

  it('hides the forge of an edited user whose forge is unknown', async () => {
    const wrapper = await mountUsers();

    await rows(wrapper)[3].find('[data-action="edit"]').trigger('click');

    expect(inDialog('[data-field="forge"]')).toBeNull();
  });

  it('keeps the form open and the row as it was when saving fails', async () => {
    api.updateUser.mockRejectedValue(new Error('boom'));
    const wrapper = await mountUsers();

    await rows(wrapper)[0].find('[data-action="edit"]').trigger('click');
    await type('[data-field="email"]', 'changed@example.com');
    await submitForm();

    expect(notify).not.toHaveBeenCalledWith(expect.objectContaining({ type: 'success' }));
    expect(dialog()).not.toBeNull();
  });

  it('cancels without saving', async () => {
    const wrapper = await mountUsers();

    await rows(wrapper)[0].find('[data-action="edit"]').trigger('click');
    inDialog<HTMLButtonElement>('[data-action="cancel"]')!.click();
    await flushPromises();

    expect(dialog()).toBeNull();
    expect(api.updateUser).not.toHaveBeenCalled();
  });

  it('deletes a user after confirming, with the upstream warning and toast', async () => {
    const wrapper = await mountUsers();

    await rows(wrapper)[3].find('[data-action="delete"]').trigger('click');
    expect(dialog()?.textContent).toContain('Delete dave?');
    expect(dialog()?.textContent).toContain('This will also delete all repositories owned by this user.');
    inDialog<HTMLButtonElement>('[data-confirm="ok"]')!.click();
    await flushPromises();

    expect(api.deleteUser).toHaveBeenCalledWith(expect.objectContaining({ id: 4, login: 'dave' }));
    expect(notify).toHaveBeenCalledWith({ title: 'User deleted', type: 'success' });
    expect(reloadCounts).toHaveBeenCalledTimes(1);
    expect(dialog()).toBeNull();
  });

  it('does not delete when the confirmation is cancelled', async () => {
    const wrapper = await mountUsers();

    await rows(wrapper)[3].find('[data-action="delete"]').trigger('click');
    inDialog<HTMLButtonElement>('[data-confirm="cancel"]')!.click();
    await flushPromises();

    expect(api.deleteUser).not.toHaveBeenCalled();
  });
});
