import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const root = new URL('../../', import.meta.url);
const read = (path) => JSON.parse(readFileSync(new URL(path, root), 'utf8'));
const FOLDERS = ['', 'backend/', 'frontend/'];

const parse = (version) => version.split('.').map(Number).concat(0, 0).slice(0, 3);
const compare = (a, b) => a[0] - b[0] || a[1] - b[1] || a[2] - b[2];

/** Understands the forms used in "engines": ">=1.2", "^1.2.3", "20", "8.*" and "||". */
const satisfies = (version, range) => range.split('||').some((part) => {
  const [, operator, wanted] = part.trim().match(/^(>=|\^)?\s*(\d+(?:\.\d+)*)(?:\.\*)?$/);
  const enough = compare(version, parse(wanted)) >= 0;
  return operator === '>=' ? enough : enough && version[0] === parse(wanted)[0];
});

for (const folder of FOLDERS) {
  test(`every Node version declared in ${folder || './'}package.json works for its packages`, () => {
    const declared = read(`${folder}package.json`).engines.node;
    // The lowest version of each part of the range is the critical one
    const lowest = declared.split('||').map((part) => parse(part.replace(/[^\d.]/g, '')));
    const lock = read(`${folder}package-lock.json`).packages;
    assert.equal(lock[''].engines.node, declared, 'the lockfile agrees');

    const refused = [];
    for (const [name, { engines, optional }] of Object.entries(lock)) {
      if (!name || optional || !engines?.node) continue;
      for (const version of lowest) {
        if (!satisfies(version, engines.node)) refused.push(`${name} needs ${engines.node}, not ${version.join('.')}`);
      }
    }
    assert.deepEqual(refused, []);
  });
}

test('all three folders declare the same range', () => {
  assert.equal(new Set(FOLDERS.map((folder) => read(`${folder}package.json`).engines.node)).size, 1);
});
