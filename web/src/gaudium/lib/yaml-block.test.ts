import { encode } from 'js-base64';
import { describe, expect, it } from 'vitest';

import type { PipelineConfig } from '~/lib/api/types';

import { indexStepBlocks, stepBlock } from './yaml-block';

function config(name: string, yaml: string): PipelineConfig {
  return { hash: name, name, data: encode(yaml) };
}

const MAP_FORM = `when:
  - event: push

steps:
  install:
    image: node:22
    commands:
      - npm ci

  # runs after install
  build:
    image: node:22
    commands: |
      npm run build
      echo "name: not-a-step"

  test:
    image: node:22
    commands:
      - npm test
`;

const LIST_FORM = `steps:
  - name: install
    image: node:22
    commands:
      - npm ci
  - image: node:22
    name: "build"
    commands:
      - npm run build
  - name: test # unit tests
    image: node:22

services:
  - name: postgres
    image: postgres:16
`;

const ANCHORS = `x-node: &node
  image: node:22
  environment:
    CI: 'true'

x-cache: &cache
  volumes:
    - /cache:/cache

steps:
  install:
    <<: *node
    commands:
      - npm ci
  build:
    <<: [*node, *cache]
    commands:
      - npm run build
  plain:
    image: alpine
`;

const DETACHED = `steps:
  server:
    image: nginx
    detach: true
  e2e:
    image: cypress
    settings:
      detach: true
  check:
    image: alpine
    detach: false
`;

describe('indexStepBlocks + stepBlock', () => {
  it('cuts a map-form step block without the next step', () => {
    const index = indexStepBlocks([config('build', MAP_FORM)]);
    const block = stepBlock(index, 'build', 'build');

    expect(block?.text).toBe(
      ['build:', '  image: node:22', '  commands: |', '    npm run build', '    echo "name: not-a-step"'].join('\n'),
    );
    expect(block?.text).not.toContain('test:');
    expect(block?.text).not.toContain('# runs after install');
  });

  it('cuts the last map-form step up to the end of the file', () => {
    const index = indexStepBlocks([config('build', MAP_FORM)]);

    expect(stepBlock(index, 'build', 'test')?.text).toBe(
      ['test:', '  image: node:22', '  commands:', '    - npm test'].join('\n'),
    );
  });

  it('does not treat text inside a block scalar as a step', () => {
    const index = indexStepBlocks([config('build', MAP_FORM)]);

    expect(stepBlock(index, 'build', 'not-a-step')).toBeUndefined();
    expect([...(index.get('build')?.keys() ?? [])]).toEqual(['install', 'build', 'test']);
  });

  it('cuts a list-form step block by its name, wherever the name key is', () => {
    const index = indexStepBlocks([config('ci', LIST_FORM)]);

    expect(stepBlock(index, 'ci', 'install')?.text).toBe(
      ['- name: install', '  image: node:22', '  commands:', '    - npm ci'].join('\n'),
    );
    expect(stepBlock(index, 'ci', 'build')?.text).toBe(
      ['- image: node:22', '  name: "build"', '  commands:', '    - npm run build'].join('\n'),
    );
    expect(stepBlock(index, 'ci', 'test')?.text).toBe(['- name: test # unit tests', '  image: node:22'].join('\n'));
  });

  it('stops a list-form section at the next top-level key and indexes services', () => {
    const index = indexStepBlocks([config('ci', LIST_FORM)]);

    expect(stepBlock(index, 'ci', 'test')?.text).not.toContain('services');
    expect(stepBlock(index, 'ci', 'postgres')?.text).toBe(['- name: postgres', '  image: postgres:16'].join('\n'));
  });

  it('accepts list items at the same indentation as the steps key', () => {
    const yaml = [
      'steps:',
      '- name: lint',
      '  image: alpine',
      '- name: vet',
      '  image: golang',
      'when:',
      '  event: push',
    ];
    const index = indexStepBlocks([config('go', yaml.join('\n'))]);

    expect(stepBlock(index, 'go', 'lint')?.text).toBe('- name: lint\n  image: alpine');
    expect(stepBlock(index, 'go', 'vet')?.text).toBe('- name: vet\n  image: golang');
  });

  it('includes the block of the anchor the step inherits', () => {
    const index = indexStepBlocks([config('web', ANCHORS)]);
    const install = stepBlock(index, 'web', 'install');

    expect(install?.text).toBe(['install:', '  <<: *node', '  commands:', '    - npm ci'].join('\n'));
    expect(install?.anchor).toBe(['x-node: &node', '  image: node:22', '  environment:', "    CI: 'true'"].join('\n'));
  });

  it('includes every anchor of a merge list, in file order', () => {
    const index = indexStepBlocks([config('web', ANCHORS)]);

    expect(stepBlock(index, 'web', 'build')?.anchor).toBe(
      [
        'x-node: &node',
        '  image: node:22',
        '  environment:',
        "    CI: 'true'",
        '',
        'x-cache: &cache',
        '  volumes:',
        '    - /cache:/cache',
      ].join('\n'),
    );
  });

  it('keeps file order when the merge list names the anchors in another order', () => {
    const yaml = ANCHORS.replace('<<: [*node, *cache]', '<<: [*cache, *node]');
    const index = indexStepBlocks([config('web', yaml)]);

    expect(stepBlock(index, 'web', 'build')?.anchor?.startsWith('x-node: &node')).toBe(true);
  });

  it('uses the anchor defined before the step when the name is defined again later', () => {
    const yaml = [
      'x-img: &img',
      '  image: node:22',
      'steps:',
      '  build:',
      '    <<: *img',
      'x-later: &img',
      '  image: alpine',
    ].join('\n');
    const index = indexStepBlocks([config('web', yaml)]);

    expect(stepBlock(index, 'web', 'build')?.anchor).toBe('x-img: &img\n  image: node:22');
  });

  it('has no anchor when the step inherits nothing', () => {
    const index = indexStepBlocks([config('web', ANCHORS)]);

    expect(stepBlock(index, 'web', 'plain')?.anchor).toBeUndefined();
  });

  it('marks detached only for the step-level `detach: true`', () => {
    const index = indexStepBlocks([config('e2e', DETACHED)]);

    expect(stepBlock(index, 'e2e', 'server')?.detached).toBe(true);
    expect(stepBlock(index, 'e2e', 'e2e')?.detached).toBe(false);
    expect(stepBlock(index, 'e2e', 'check')?.detached).toBe(false);
  });

  it('marks detached when the inherited anchor sets it', () => {
    const yaml = ['x-bg: &bg', '  detach: true', 'steps:', '  db:', '    <<: *bg', '    image: redis'].join('\n');
    const index = indexStepBlocks([config('svc', yaml)]);

    expect(stepBlock(index, 'svc', 'db')?.detached).toBe(true);
  });

  it('keys each config by the workflow name the server gives it', () => {
    const index = indexStepBlocks([config('.woodpecker/lint.yaml', 'steps:\n  lint:\n    image: alpine\n')]);

    expect(stepBlock(index, 'lint', 'lint')?.text).toBe('lint:\n  image: alpine');
  });

  it('returns undefined for a missing step, a missing workflow and a config that does not decode', () => {
    const index = indexStepBlocks([
      config('build', MAP_FORM),
      { hash: 'x', name: 'broken', data: '%%% not base64 %%%' },
      config('empty', 'labels:\n  platform: linux\n'),
    ]);

    expect(stepBlock(index, 'build', 'deploy')).toBeUndefined();
    expect(stepBlock(index, 'release', 'build')).toBeUndefined();
    expect(stepBlock(index, 'broken', 'build')).toBeUndefined();
    expect(stepBlock(index, 'empty', 'build')).toBeUndefined();
    expect(stepBlock(index, 'build', 'install')).toBeDefined();
  });

  it('returns an empty index for no configs', () => {
    expect(indexStepBlocks([]).size).toBe(0);
  });
});
