import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

// Lowest version without a known vulnerability
const PATCHED = {
  backend: { minimatch: '11.0.25', semver: '7.8.6' },
  frontend: { minimatch: '11.0.25', zod: '4.6.6', semver: '6.3.2' }
};

const compare = (a, b) => {
  const [x, y] = [a, b].map((version) => version.split('.').map(Number));
  return x[0] - y[0] || x[1] - y[1] || x[2] - y[2];
};

for (const [folder, patched] of Object.entries(PATCHED)) {
  test(`the ${folder} lockfile has the patched developer tools`, () => {
    const lock = JSON.parse(readFileSync(new URL(`../../${folder}/package-lock.json`, import.meta.url), 'utf8'));
    for (const [path, { version }] of Object.entries(lock.packages)) {
      const minimum = patched[path.split('node_modules/').at(-1)];
      if (minimum) assert.ok(compare(version, minimum) >= 0, `${path} is ${version}, needs ${minimum}`);
    }
  });
}
