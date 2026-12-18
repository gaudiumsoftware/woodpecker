// A simple YAML highlight, one line at a time, without a YAML parser: comments, keys and secret
// names. Line by line keeps each line its own anchor; a token never spans lines.

export type YamlTokenKind = 'comment' | 'key' | 'secret';

export interface YamlToken {
  text: string;
  kind?: YamlTokenKind;
}

const COMMENT = /^(\s*)(#.*)$/;
// An optional list dash, then a plain or quoted key followed by ":" and a space or the line end.
const KEY = /^(\s*(?:-\s+)?)("[^"]*"|'[^']*'|[\w.$/-]+):(?=\s|$)/;
const SECRET = /(from_secret:\s*)([\w.-]+)/;
const OWN_SECRET = /^(:\s*)([\w.-]+)/;

export function highlightYamlLine(line: string): YamlToken[] {
  const comment = COMMENT.exec(line);
  if (comment) {
    const tokens: YamlToken[] = [{ text: comment[1] }, { text: comment[2], kind: 'comment' }];
    return tokens.filter((t) => t.text !== '');
  }

  const tokens: YamlToken[] = [];
  let rest = line;
  const key = KEY.exec(rest);
  if (key) {
    if (key[1] !== '') tokens.push({ text: key[1] });
    tokens.push({ text: key[2], kind: 'key' });
    rest = rest.slice(key[1].length + key[2].length);
  }

  // `from_secret: name`, as a key of its own or inside a flow mapping.
  const secret = key?.[2] === 'from_secret' ? OWN_SECRET.exec(rest) : SECRET.exec(rest);
  if (secret) {
    const start = secret.index + secret[1].length;
    tokens.push({ text: rest.slice(0, start) }, { text: secret[2], kind: 'secret' });
    rest = rest.slice(start + secret[2].length);
  }

  tokens.push({ text: rest });
  return tokens.filter((t) => t.text !== '');
}
