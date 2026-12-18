import { describe, expect, it } from 'vitest';

import { configLineLocation, fieldLine } from './config-anchor';

const YAML = `when:
  event: push

steps:
  # the build
  build:
    image: golang
    commands:
      - go build
  e2e-1:
    image: node
    depends_on: [sim-4]

services:
  db:
    image: postgres
`;

const LIST_FORM = `steps:
  - name: build
    image: golang
  - name: test
    image: node
`;

describe('configLineLocation', () => {
  it('points at a line of a file in the Config tab', () => {
    expect(configLineLocation('.woodpecker/test.yaml', 12)).toEqual({
      name: 'repo-pipeline-config',
      hash: '#.woodpecker/test.yaml:L12',
    });
    expect(configLineLocation('.woodpecker/test.yaml')).toEqual({
      name: 'repo-pipeline-config',
      hash: '#.woodpecker/test.yaml:L1',
    });
  });
});

describe('fieldLine', () => {
  it('follows the keys of the field down the indentation', () => {
    expect(fieldLine(YAML, 'steps.e2e-1.depends_on')).toBe(12);
    expect(fieldLine(YAML, 'steps.build.image')).toBe(7);
    expect(fieldLine(YAML, 'when.event')).toBe(2);
  });

  it('only matches direct children, not a key of the same name deeper in a sibling', () => {
    expect(fieldLine(YAML, 'services.db.image')).toBe(16);
    expect(fieldLine(YAML, 'image')).toBeUndefined();
  });

  it('finds steps in list form by name or by index', () => {
    expect(fieldLine(LIST_FORM, 'steps.test.image')).toBe(5);
    expect(fieldLine(LIST_FORM, 'steps[1].image')).toBe(5);
    expect(fieldLine(LIST_FORM, 'steps[0]')).toBe(2);
  });

  it('stops at the deepest key it finds, and gives nothing when even the first is missing', () => {
    expect(fieldLine(YAML, 'steps.build.missing')).toBe(6);
    expect(fieldLine(YAML, 'pipeline')).toBeUndefined();
  });
});
