import { describe, expect, it } from 'vitest';

import { highlightYamlLine } from './yaml-highlight';

const text = (line: string) =>
  highlightYamlLine(line)
    .map((t) => t.text)
    .join('');

describe('highlightYamlLine', () => {
  it('marks a whole comment line', () => {
    expect(highlightYamlLine('  # cache the modules')).toEqual([
      { text: '  ' },
      { text: '# cache the modules', kind: 'comment' },
    ]);
  });

  it('marks the key of a mapping, with or without a list dash or quotes', () => {
    expect(highlightYamlLine('steps:')).toEqual([{ text: 'steps', kind: 'key' }, { text: ':' }]);
    expect(highlightYamlLine('  - name: build')).toEqual([
      { text: '  - ' },
      { text: 'name', kind: 'key' },
      { text: ': build' },
    ]);
    expect(highlightYamlLine('"on push": true')[0]).toEqual({ text: '"on push"', kind: 'key' });
  });

  it('marks the secret name of from_secret, as its own key or inline', () => {
    expect(highlightYamlLine('    from_secret: gh_token')).toEqual([
      { text: '    ' },
      { text: 'from_secret', kind: 'key' },
      { text: ': ' },
      { text: 'gh_token', kind: 'secret' },
    ]);
    expect(highlightYamlLine('  token: { from_secret: gh_token }').filter((t) => t.kind)).toEqual([
      { text: 'token', kind: 'key' },
      { text: 'gh_token', kind: 'secret' },
    ]);
  });

  it('leaves list items, URLs and empty lines plain, without losing text', () => {
    expect(highlightYamlLine('  - go test ./...')).toEqual([{ text: '  - go test ./...' }]);
    expect(highlightYamlLine('image: https://example.com/a:b').filter((t) => t.kind)).toEqual([
      { text: 'image', kind: 'key' },
    ]);
    expect(text('image: https://example.com/a:b')).toBe('image: https://example.com/a:b');
    expect(highlightYamlLine('')).toEqual([]);
  });
});
