// The tree of the changed files of a pipeline, built as the upstream PipelineChangedFiles does:
// paths in server order, and chains of folders with a single
// folder inside merged into one node ("src/lib/utils"). Each folder counts the files under it.

export interface FileNode {
  name: string;
  path: string;
  isDirectory: boolean;
  children: FileNode[];
  files: number;
}

function collapse(node: FileNode): FileNode {
  if (!node.isDirectory) return node;
  let current: FileNode = { ...node, children: node.children.map(collapse) };
  while (current.children.length === 1 && current.children[0].isDirectory) {
    const only = current.children[0];
    current = { ...only, name: `${current.name}/${only.name}` };
  }
  return current;
}

function count(node: FileNode): number {
  node.files = node.isDirectory ? node.children.reduce((sum, child) => sum + count(child), 0) : 1;
  return node.files;
}

export function buildFileTree(paths: string[]): FileNode[] {
  const roots: FileNode[] = [];
  for (const file of paths) {
    const parts = file.split('/');
    let level = roots;
    parts.forEach((part, index) => {
      let node = level.find((n) => n.name === part);
      if (!node) {
        node = {
          name: part,
          path: parts.slice(0, index + 1).join('/'),
          isDirectory: index < parts.length - 1,
          children: [],
          files: 0,
        };
        level.push(node);
      }
      level = node.children;
    });
  }
  const tree = roots.map(collapse);
  tree.forEach(count);
  return tree;
}
