import { readFileSync, existsSync } from 'node:fs';
import { test } from 'node:test';
import assert from 'node:assert/strict';

for (const path of ['index.html', ...(existsSync('dist/index.html') ? ['dist/index.html'] : [])]) {
  test(`${path}: bundled login does not depend on obsolete remote helper/redirect`, () => {
    const html = readFileSync(path, 'utf8');
    assert.match(html, /rj-account-bootstrap:start[\s\S]*?rj-account-bootstrap:end/);
    assert.doesNotMatch(html, /<script[^>]+src=["']\/js\/rejson-account\.js/);
    assert.doesNotMatch(html, /document\.write\([^)]*rejson-account/);
  });
}
test('local account provider is installed before React renders', () => {
  const main = readFileSync('src/main.tsx', 'utf8');
  assert.ok(main.indexOf('installDirectAccount(window)') < main.indexOf('createRoot(rootEl)'));
  const source = readFileSync('src/game/directAccount.ts', 'utf8');
  assert.match(source, /accountOriginSupported\(win.location.origin\)/);
  assert.match(source, /community_login/);
  assert.match(source, /mconline_identity/);
});
