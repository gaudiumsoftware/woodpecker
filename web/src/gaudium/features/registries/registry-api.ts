import type WoodpeckerClient from '~/lib/api';
import type { Registry } from '~/lib/api/types';

import type { Level, Scope } from '../levels';

// What a registry screen works on; see SecretTarget.
export interface RegistryTarget {
  scope: Scope;
  repoId?: number;
  orgId?: number;
}

// The levels each upstream screen loads, in this order: the repository screen also shows its
// organization's and the global registries, the organization screen the global ones.
export const REGISTRY_LEVELS: Record<Scope, Level[]> = {
  repo: ['repo', 'org', 'global'],
  org: ['org', 'global'],
  user: ['org'],
  global: ['global'],
};

function need(id: number | undefined, what: string): number {
  if (id === undefined) throw new Error(`Unexpected: the ${what} id is missing`);
  return id;
}

// The calls of the upstream Registries, OrgRegistries, UserRegistries and AdminRegistries views.
export function registryApi(client: WoodpeckerClient, target: RegistryTarget) {
  const repoId = () => need(target.repoId, 'repository');
  const orgId = () => need(target.orgId, 'organization');

  return {
    async list(level: Level, page: number): Promise<Registry[] | null> {
      if (level === 'repo') return client.getRegistryList(repoId(), { page });
      if (level === 'org') return client.getOrgRegistryList(orgId(), { page });
      return client.getGlobalRegistryList({ page });
    },
    async create(registry: Partial<Registry>): Promise<unknown> {
      if (target.scope === 'repo') return client.createRegistry(repoId(), registry);
      if (target.scope === 'global') return client.createGlobalRegistry(registry);
      return client.createOrgRegistry(orgId(), registry);
    },
    async update(registry: Partial<Registry>): Promise<unknown> {
      if (target.scope === 'repo') return client.updateRegistry(repoId(), registry);
      if (target.scope === 'global') return client.updateGlobalRegistry(registry);
      return client.updateOrgRegistry(orgId(), registry);
    },
    // Only the repository screen encodes the address, as upstream does.
    async remove(address: string): Promise<unknown> {
      if (target.scope === 'repo') return client.deleteRegistry(repoId(), encodeURIComponent(address));
      if (target.scope === 'global') return client.deleteGlobalRegistry(address);
      return client.deleteOrgRegistry(orgId(), address);
    },
  };
}
