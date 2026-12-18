import type WoodpeckerClient from '~/lib/api';
import type { Secret } from '~/lib/api/types';

import type { Level, Scope } from '../levels';

// What a secret screen works on: the repository (repo scope, with its organization for the
// inherited secrets), the organization (org scope, or the user's personal organization on the user
// scope) or the whole server (global).
export interface SecretTarget {
  scope: Scope;
  repoId?: number;
  orgId?: number;
}

// The levels each upstream screen loads, in this order: the repository screen also shows the
// secrets of its organization and the global ones; the others only their own.
export const SECRET_LEVELS: Record<Scope, Level[]> = {
  repo: ['repo', 'org', 'global'],
  org: ['org'],
  user: ['org'],
  global: ['global'],
};

function need(id: number | undefined, what: string): number {
  if (id === undefined) throw new Error(`Unexpected: the ${what} id is missing`);
  return id;
}

// The calls of the upstream Secrets, OrgSecrets, UserSecrets and AdminSecrets views.
export function secretApi(client: WoodpeckerClient, target: SecretTarget) {
  const repoId = () => need(target.repoId, 'repository');
  const orgId = () => need(target.orgId, 'organization');

  return {
    async list(level: Level, page: number): Promise<Secret[] | null> {
      if (level === 'repo') return client.getSecretList(repoId(), { page });
      if (level === 'org') return client.getOrgSecretList(orgId(), { page });
      return client.getGlobalSecretList({ page });
    },
    async create(secret: Partial<Secret>): Promise<unknown> {
      if (target.scope === 'repo') return client.createSecret(repoId(), secret);
      if (target.scope === 'global') return client.createGlobalSecret(secret);
      return client.createOrgSecret(orgId(), secret);
    },
    async update(secret: Partial<Secret>): Promise<unknown> {
      if (target.scope === 'repo') return client.updateSecret(repoId(), secret);
      if (target.scope === 'global') return client.updateGlobalSecret(secret);
      return client.updateOrgSecret(orgId(), secret);
    },
    async remove(name: string): Promise<unknown> {
      if (target.scope === 'repo') return client.deleteSecret(repoId(), name);
      if (target.scope === 'global') return client.deleteGlobalSecret(name);
      return client.deleteOrgSecret(orgId(), name);
    },
  };
}
