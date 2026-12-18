import type { Agent } from '~/lib/api/types';

// An agent that has not called the server for longer than this is marked as without contact.
export const STALE_AFTER_SECONDS = 10 * 60;

// online: in contact in the last 10 minutes; stale: contact older than that; never: it never
// connected (the server keeps last_contact at 0).
export type AgentContact = 'online' | 'stale' | 'never';

export function agentContact(agent: Pick<Agent, 'last_contact'>, nowMs: number = Date.now()): AgentContact {
  if (!agent.last_contact) return 'never';
  return nowMs / 1000 - agent.last_contact > STALE_AFTER_SECONDS ? 'stale' : 'online';
}

export function agentName(agent: Pick<Agent, 'id' | 'name'>): string {
  return agent.name || `Agent ${agent.id}`;
}
