import { describe, expect, it } from 'vitest';

import { buildFileTree } from './file-tree';
import type { FileNode } from './file-tree';

const shape = (nodes: FileNode[]): unknown[] =>
  nodes.map((n) => (n.isDirectory ? { [`${n.name} (${n.files})`]: shape(n.children) } : n.name));

describe('buildFileTree', () => {
  it('groups the files in folders, in server order, each folder counting the files under it', () => {
    const tree = buildFileTree(['web/src/app.ts', 'README.md', 'web/src/main.ts', 'web/package.json']);

    expect(shape(tree)).toEqual([{ 'web (3)': [{ 'src (2)': ['app.ts', 'main.ts'] }, 'package.json'] }, 'README.md']);
  });

  it('merges a chain of folders that each hold a single folder, as upstream', () => {
    const tree = buildFileTree(['server/store/datastore/a.go', 'server/store/datastore/b.go']);

    expect(shape(tree)).toEqual([{ 'server/store/datastore (2)': ['a.go', 'b.go'] }]);
    expect(tree[0].path).toBe('server/store/datastore');
  });

  it('is empty without files', () => {
    expect(buildFileTree([])).toEqual([]);
  });
});
