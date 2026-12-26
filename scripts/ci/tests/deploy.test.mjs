import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { chmodSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';

// One stolen token that can run a workflow must not be enough to deploy code
// that is not on main, nor to put the Cloudflare token in a job that runs the
// project's dependencies (Quizzivy/infra#31). These read deploy.yml as text:
// what they check is how its jobs are written.

const workflow = readFileSync('.github/workflows/deploy.yml', 'utf8');

function jobs() {
  const [, body] = workflow.split('\njobs:\n');
  assert.ok(body, 'deploy.yml has no jobs');
  const out = {};
  const starts = [...body.matchAll(/^ {2}([a-z][a-z0-9_-]*):\s*$/gm)];
  starts.forEach((m, i) => {
    out[m[1]] = body.slice(m.index, i + 1 < starts.length ? starts[i + 1].index : body.length);
  });
  return out;
}

test('a dispatch deploys main only, and main once CI has passed on it', () => {
  const { resolve } = jobs();
  assert.ok(resolve, 'deploy.yml has no resolve job');
  const [, afterDispatch] = resolve.split('workflow_dispatch)');
  assert.ok(afterDispatch, 'resolve has no branch for a dispatch');
  const dispatch = afterDispatch.split(';;')[0];
  for (const want of ['"$DISPATCHED_FROM" != refs/heads/main', 'sha="$tip"', 'status=success']) {
    assert.ok(dispatch.includes(want), `a dispatch does not check ${want}`);
  }
});

test('the jobs that read secrets run in production and run nothing of the project', () => {
  const withSecrets = Object.entries(jobs()).filter(([, job]) => job.includes('secrets.'));
  assert.ok(withSecrets.length > 0, 'no job reads a secret: this test is not reading what it thinks it is');
  for (const [name, job] of withSecrets) {
    assert.match(job, /^ {4}environment: production\s*$/m, `${name} reads secrets outside the production environment`);
    const code = job.split('\n').filter((line) => !line.trim().startsWith('#')).join('\n');
    assert.doesNotMatch(code, /\bpnpm\b|\bnpx\b|\bnpm (install|i|run)\b/, `${name} runs the project's package manager beside its secrets`);
    assert.match(job, /npm ci --prefix deploy\/wrangler --ignore-scripts/, `${name} installs the deploy tool otherwise than from its lockfile without scripts`);
    assert.match(job, /sparse-checkout: deploy\/wrangler/, `${name} checks out more than the deploy tool`);
  }
});

test('the run\'s head_sha reaches a script through env only', () => {
  workflow.split('\n').forEach((line, i) => {
    if (line.includes('head_sha') && line.includes('${{')) {
      assert.match(line, /^\s+[A-Z][A-Z0-9_]*: \$\{\{/, `line ${i + 1} puts head_sha into a script: ${line.trim()}`);
    }
  });
});

test('the deploy tool is pinned by its lockfile', () => {
  const pkg = JSON.parse(readFileSync('deploy/wrangler/package.json', 'utf8'));
  const lock = JSON.parse(readFileSync('deploy/wrangler/package-lock.json', 'utf8'));
  const wanted = pkg.dependencies.wrangler;
  assert.match(wanted, /^\d+\.\d+\.\d+$/, 'wrangler is not pinned to one version');
  assert.equal(lock.packages['node_modules/wrangler'].version, wanted, 'the lockfile holds another wrangler than package.json names');
  for (const [path, entry] of Object.entries(lock.packages)) {
    if (path && entry.resolved) {
      assert.ok(entry.resolved.startsWith('https://registry.npmjs.org/'), `${path} resolves outside the npm registry: ${entry.resolved}`);
      assert.ok(entry.integrity, `${path} has no integrity hash`);
    }
  }
});

/** The shell of the step called `name`, as the runner gets it. */
function script(name) {
  const [, step] = workflow.split(`      - name: ${name}\n`);
  assert.ok(step, `deploy.yml has no step "${name}"`);
  const [, run] = step.split('\n        run: |\n');
  const lines = run.split('\n');
  const end = lines.findIndex((line) => line !== '' && !line.startsWith('          '));
  return lines.slice(0, end).map((line) => line.slice(10)).join('\n');
}

// Stands for curl: answers from $SITES, a list of the answers a URL gives in
// turn, the last one from then on. A header dump is the answer to `-D -`.
const FAKE_CURL = `#!/usr/bin/env node
const fs = require('node:fs');
const args = process.argv.slice(2);
const url = args.at(-1);
const file = process.env.SITES;
const sites = JSON.parse(fs.readFileSync(file, 'utf8'));
const kind = args.includes('-D') ? 'headers ' : args.includes('-w') ? 'type ' : '';
const answers = sites[kind + url];
if (!answers) { console.error('nothing at ' + kind + url); process.exit(22); }
const answer = answers.length > 1 ? answers.shift() : answers[0];
fs.writeFileSync(file, JSON.stringify(sites));
if (answer === null) process.exit(22);
process.stdout.write(answer);
`;

function readBack(changes = {}) {
  const dir = mkdtempSync(join(tmpdir(), 'read-back-'));
  try {
    const named = ['{"build":"abc"}'];
    const sites = {
      'https://my.test/version.json': named,
      'https://portal.test/version.json': named,
      'https://landing.test/version.json': named,
      'headers https://my.test/': ['x-robots-tag: noindex\r\n'],
      'headers https://portal.test/': ['x-robots-tag: noindex\r\n'],
      'headers https://landing.test/': ['content-type: text/html\r\n'],
      'https://landing.test/': ['<h1>Quizzivy</h1><meta content="https://landing.test/share.png">'],
      'type https://landing.test/share.png': ['image/png'],
      ...changes,
    };
    writeFileSync(join(dir, 'sites.json'), JSON.stringify(sites));
    writeFileSync(join(dir, 'curl'), FAKE_CURL);
    writeFileSync(join(dir, 'sleep'), `#!/bin/sh\necho "$1" >> "${dir}/slept"\n`);
    writeFileSync(join(dir, 'slept'), '');
    for (const name of ['curl', 'sleep']) chmodSync(join(dir, name), 0o755);
    const { status, stdout } = spawnSync('bash', ['-e', '-c', script('Read the sites back')], {
      encoding: 'utf8',
      env: {
        ...process.env,
        PATH: `${dir}:${process.env.PATH}`,
        SITES: join(dir, 'sites.json'),
        BUILD: 'abc',
        LANDING_PAGES_PROJECT: 'landing',
        STUDENT_ORIGIN: 'https://my.test',
        STAFF_ORIGIN: 'https://portal.test',
        LANDING_ORIGIN: 'https://landing.test',
      },
    });
    const waits = readFileSync(join(dir, 'slept'), 'utf8').split('\n').filter(Boolean).length;
    return { status, stdout, waits };
  } finally {
    rmSync(dir, { recursive: true });
  }
}

test('the sites are read back at once when they are all in place', () => {
  const { status, stdout, waits } = readBack();
  assert.equal(status, 0, stdout);
  assert.equal(waits, 0);
});

test('what still comes from the build before is asked for again', () => {
  const old = 'content-type: text/html\r\n';
  const { status, stdout, waits } = readBack({
    'https://portal.test/version.json': [null, '{"build":"old"}', '{"build":"abc"}'],
    'headers https://portal.test/': [old, old, 'x-robots-tag: noindex\r\n'],
    'headers https://landing.test/': ['x-robots-tag: noindex\r\n', old],
    'https://landing.test/': ['<p>', '<h1>https://landing.test/share.png'],
    'type https://landing.test/share.png': ['text/html', 'image/png'],
  });
  assert.equal(status, 0, stdout);
  assert.equal(waits, 7);
});

for (const [what, changes, said] of [
  ['a build that never comes', { 'https://my.test/version.json': ['{"build":"old"}'] }, /my\.test does not serve abc/],
  ['a header that is really missing', { 'headers https://portal.test/': ['content-type: text/html\r\n'] }, /portal\.test\/ is not kept out/],
  ['a landing site kept out of search results', { 'headers https://landing.test/': ['x-robots-tag: noindex\r\n'] }, /landing\.test\/ tells search engines/],
  ['a landing site that does not answer', { 'headers https://landing.test/': [null] }, /landing\.test\/ tells search engines/],
  ['a page without its heading', { 'https://landing.test/': ['<p>https://landing.test/share.png'] }, /lacks <h1/],
  ['a share picture that is a page', { 'type https://landing.test/share.png': ['text/html'] }, /share\.png is not a picture/],
]) {
  test(`${what} still fails the deploy`, () => {
    const { status, stdout, waits } = readBack(changes);
    assert.equal(status, 1, stdout);
    assert.match(stdout, said);
    assert.equal(waits, 29);
  });
}
