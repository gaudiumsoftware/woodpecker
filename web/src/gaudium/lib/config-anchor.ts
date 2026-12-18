import type { RouteLocationRaw } from 'vue-router';

// The line anchors of a configuration file in the Config tab are prefixed with its name, so the
// files of a pipeline keep their lines apart: `#.woodpecker/build.yaml:L12`.
export function configAnchorPrefix(file: string): string {
  return `${file}:`;
}

export function configLineLocation(file: string, line = 1): RouteLocationRaw {
  return { name: 'repo-pipeline-config', hash: `#${configAnchorPrefix(file)}L${line}` };
}
