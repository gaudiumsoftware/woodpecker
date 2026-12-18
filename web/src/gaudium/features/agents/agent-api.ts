import type WoodpeckerClient from '~/lib/api';
import type { Agent } from '~/lib/api/types';

// Whose agents a screen manages: the whole server (admin), an organization (org) or the user's
// personal organization (user).
export type AgentScope = 'admin' | 'org' | 'user';

export interface AgentTarget {
  scope: AgentScope;
  // The organization of the org scope, or the user's personal organization on the user scope.
  orgId?: number;
}

function need(id: number | undefined): number {
  if (id === undefined) throw new Error('Unexpected: the organization id is missing');
  return id;
}

// The calls of the upstream AdminAgents, OrgAgents and UserAgents views.
export function agentApi(client: WoodpeckerClient, target: AgentTarget) {
  const admin = target.scope === 'admin';
  const orgId = () => need(target.orgId);

  return {
    async list(page: number): Promise<Agent[] | null> {
      return admin ? client.getAgents({ page }) : client.getOrgAgents(orgId(), { page });
    },
    async create(agent: Partial<Agent>): Promise<Agent> {
      return admin ? client.createAgent(agent) : client.createOrgAgent(orgId(), agent);
    },
    async update(agent: Agent): Promise<Agent | void> {
      return admin ? client.updateAgent(agent) : client.updateOrgAgent(orgId(), agent.id, agent);
    },
    async remove(agent: Agent): Promise<unknown> {
      return admin ? client.deleteAgent(agent) : client.deleteOrgAgent(orgId(), agent.id);
    },
  };
}
