import { describe, expect, it } from 'vitest';

import { levelOf, mergeLevels, ownLevel } from './levels';

const item = (name: string, repo_id: number, org_id: number) => ({ name, repo_id, org_id });
const byName = (i: { name: string }) => i.name;

describe('levelOf', () => {
  it('tells repository, organization and global items apart', () => {
    expect(levelOf(item('a', 7, 0))).toBe('repo');
    expect(levelOf(item('a', 0, 3))).toBe('org');
    expect(levelOf(item('a', 0, 0))).toBe('global');
  });
});

describe('ownLevel', () => {
  it('edits the personal organization on the user scope', () => {
    expect(ownLevel('repo')).toBe('repo');
    expect(ownLevel('org')).toBe('org');
    expect(ownLevel('user')).toBe('org');
    expect(ownLevel('global')).toBe('global');
  });
});

describe('mergeLevels', () => {
  it('lets the most specific level hide the others with the same key', () => {
    const merged = mergeLevels(
      [item('token', 0, 0), item('token', 0, 3), item('token', 7, 0), item('only-org', 0, 3)],
      byName,
      'repo',
      true,
    );

    expect(merged.map((s) => [s.name, s.level])).toEqual([
      ['token', 'repo'],
      ['only-org', 'org'],
    ]);
  });

  it('sorts by level, then by key, and makes only the own level editable', () => {
    const merged = mergeLevels(
      [item('zeta', 0, 0), item('beta', 0, 3), item('alpha', 0, 3), item('omega', 7, 0), item('delta', 7, 0)],
      byName,
      'repo',
      true,
    );

    expect(merged.map((s) => s.name)).toEqual(['delta', 'omega', 'alpha', 'beta', 'zeta']);
    expect(merged.map((s) => s.edit)).toEqual([true, true, false, false, false]);
  });

  it('makes organization items editable on the organization and user scopes, global ones not', () => {
    const items = [item('b', 0, 3), item('a', 0, 0)];

    expect(mergeLevels(items, byName, 'org', true).map((s) => [s.name, s.edit])).toEqual([
      ['b', true],
      ['a', false],
    ]);
    expect(mergeLevels([item('b', 0, 3)], byName, 'user', false)[0].edit).toBe(true);
    expect(mergeLevels([item('a', 0, 0)], byName, 'global', false)[0].edit).toBe(true);
  });

  it('keeps the server order when the screen loads a single level', () => {
    const merged = mergeLevels([item('b', 0, 3), item('a', 0, 3)], byName, 'org', false);

    expect(merged.map((s) => s.name)).toEqual(['b', 'a']);
  });
});
