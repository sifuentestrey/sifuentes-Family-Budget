import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const source = path => readFileSync(new URL('../'+path, import.meta.url), 'utf8');

test('weekly view ships in the published web tree and uses the existing auth client', () => {
  const home = source('web/simple-home.js');
  assert.ok(home.includes('href="./week/index.html"'));
  assert.ok(home.indexOf('href="./week/index.html"') < home.indexOf('Checking now'));
  assert.match(source('web/week/index.html'), /src="\.\/app\.js"/);
  assert.match(source('web/week/app.js'), /\.\.\/supabase-client\.js/);
  assert.match(source('web/sw.js'), /new URL\('\.\/week\/'/);
});

test('saving a week is a revision-checked update scoped to the current household', () => {
  const link = source('web/week/src/link.ts');
  assert.match(link, /eq\('household_id',id\)/);
  assert.match(link, /eq\('revision',revision\)/);
  assert.doesNotMatch(link, /service_role|create_household_invite/);
});

