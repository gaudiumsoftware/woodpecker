import type { Forge, ForgeType } from '~/lib/api/types';

// The rules of the upstream AdminForgeForm, kept apart from the markup.

const DEFAULT_URLS: Partial<Record<ForgeType, string>> = {
  github: 'github.com',
  gitlab: 'gitlab.com',
  bitbucket: 'bitbucket.org',
};

// Where each type creates OAuth applications, under the forge URL; an addon has no such page.
const OAUTH_APP_PATHS: Record<ForgeType, string | undefined> = {
  github: '/settings/applications/new',
  gitlab: '/-/user_settings/applications',
  gitea: '/user/settings/applications',
  forgejo: '/user/settings/applications',
  bitbucket: '/account/settings/app-passwords',
  'bitbucket-dc': '/account/settings/app-passwords',
  addon: undefined,
};

// The URL a new forge of each type starts with.
export function defaultForgeUrl(type: ForgeType | undefined): string {
  return (type !== undefined ? DEFAULT_URLS[type] : undefined) ?? '';
}

// Changing the type swaps the URL for the new type's default, unless the user already typed one.
export function withForgeType(forge: Partial<Forge>, type: ForgeType): Partial<Forge> {
  const url = forge.url ?? '';
  if (url === '' || url === defaultForgeUrl(forge.type)) {
    return { ...forge, type, url: defaultForgeUrl(type) };
  }
  return { ...forge, type };
}

// Where the forge's OAuth applications are created.
export function oauthAppUrl(forge: Partial<Forge>): string {
  const url = forge.url ?? '';
  const path = forge.type !== undefined ? OAUTH_APP_PATHS[forge.type] : undefined;
  if (url === '' || path === undefined) return '';
  return `${url.startsWith('http') ? '' : 'https://'}${url.replace(/\/$/, '')}${path}`;
}

// What the form sends: the URL with a scheme, and the OAuth host only when it differs from it.
export function normalizeForge(forge: Partial<Forge>): Partial<Forge> {
  const result = { ...forge };
  if (result.url?.startsWith('http') !== true) result.url = `https://${result.url ?? ''}`;
  if (result.oauth_host === result.url) result.oauth_host = '';
  if (result.oauth_host !== undefined && result.oauth_host !== '' && !result.oauth_host.startsWith('http')) {
    result.oauth_host = `https://${result.oauth_host}`;
  }
  return result;
}

// The type-specific options (merge-ref, public-only, git-username, git-password, executable) live
// in the `additional_options` map, as upstream sends them.
export function withOption(forge: Partial<Forge>, key: string, value: unknown): Partial<Forge> {
  return { ...forge, additional_options: { ...forge.additional_options, [key]: value } };
}
