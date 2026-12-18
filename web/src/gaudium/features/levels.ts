// Where a secret or registry lives, and the screens that manage them. `user` is the personal
// organization of the signed-in user: same API as an organization.
export type Scope = 'repo' | 'org' | 'user' | 'global';
export type Level = 'repo' | 'org' | 'global';

export interface Leveled {
  repo_id: number;
  org_id: number;
}

// The level a scope edits: the user's secrets are organization secrets.
export function ownLevel(scope: Scope): Level {
  return scope === 'user' ? 'org' : scope;
}

export function levelOf(item: Leveled): Level {
  if (item.repo_id !== 0) return 'repo';
  if (item.org_id !== 0) return 'org';
  return 'global';
}

export type WithLevel<T> = T & { level: Level; edit: boolean };

const ORDER: Record<Level, number> = { repo: 0, org: 1, global: 2 };

// The list a screen shows: the most specific level wins when two items share a key, and only the
// screen's own level is editable. A screen that loads several levels (upstream repo and org
// screens) sorts by level, then by key; one with a single level keeps the server order.
export function mergeLevels<T extends Leveled>(
  items: T[],
  keyOf: (item: T) => string,
  scope: Scope,
  sort: boolean,
): WithLevel<T>[] {
  const own = ownLevel(scope);
  const byKey = new Map<string, WithLevel<T>>();
  for (const item of items) {
    const level = levelOf(item);
    const key = keyOf(item);
    const current = byKey.get(key);
    if (current === undefined || ORDER[level] < ORDER[current.level]) {
      byKey.set(key, { ...item, level, edit: level === own });
    }
  }
  const merged = [...byKey.values()];
  if (!sort) return merged;
  return merged.toSorted((a, b) => ORDER[a.level] - ORDER[b.level] || keyOf(a).localeCompare(keyOf(b)));
}
