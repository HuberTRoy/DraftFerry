import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { assertRichEditor } from '../../../scripts/cdp-publish.mjs';

const cli = fileURLToPath(new URL('publish.mjs', import.meta.url));
const run = (...args) => spawnSync(process.execPath, [cli, '--input', fileURLToPath(new URL('../../../references/source.md', import.meta.url)), '--title', 'Example', ...args], { encoding: 'utf8' });

test('Teletype defaults to local preparation', () => {
  const result = run();
  assert.equal(result.status, 0, result.stderr);
  assert.equal(JSON.parse(result.stdout).title, 'Example');
});

test('Teletype rejects cross-account and non-editor URLs before connecting', () => {
  for (const path of ['@other/editor/abc', '@example/abc', '@example/editor/../abc']) {
    const result = run('--draft', '--account', '@example', '--draft-url', 'https://teletype.in/' + path);
    assert.equal(result.status, 1);
    assert.match(result.stderr, /Invalid draft URL/);
  }
});

test('paragraph anchors do not count as article links', async () => {
  const href = 'https://example.org/';
  const article = { evaluate: fn => fn({
    textContent: 'Read',
    querySelectorAll: selector => {
      const link = { href, textContent: 'Read' };
      if (selector === 'a') return [{ textContent: '' }, link];
      return selector === 'a[href]' ? [link] : [];
    },
  }) };
  await assertRichEditor(article, { text: 'Read', links: [{ href, label: 'Read' }], structure: [] });
});
