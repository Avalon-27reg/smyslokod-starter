#!/usr/bin/env node

'use strict';

// Тесты floor-guard.mjs. Первая часть - контрактный набор эталона addyosmani/agent-skills
// (scripts/floor-guard-reference-test.js, MIT, v0.6.13) без изменений сценариев, только
// направлен на наш скрипт и сверяет русские подсказки. Вторая часть - наши случаи.
// Запуск: node --test ~/.claude/skills/premerge-check/scripts/floor-guard.test.cjs

const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const { after, before, test } = require('node:test');

const CONSTRAINTS = [
  '# Constraints',
  '',
  'Last reviewed: 2026-08-08 by @owner',
  '',
  '## Floor',
  '- No skipped tests.',
  '- Latency: p95 under 200 ms and p99 under 900 ms.',
  '',
  '| Dimension | Rule |',
  '|---|---|',
  '| Coverage | >= 80% |',
  '| Bundle | <= 200 KB |',
  '',
  '## Exceptions',
  '',
  '| ID | Rule | Owner | Expires |',
  '|---|---|---|---|',
  '| W1 | no-explicit-any | @owner | 2026-11-01 |',
  '',
].join('\n');

let scratch;
let guard;
const sandboxes = [];

before(() => {
  scratch = fs.mkdtempSync(path.join(os.tmpdir(), 'floor-guard-test-'));
  guard = path.join(__dirname, 'floor-guard.mjs');
});

after(() => {
  for (const dir of sandboxes) fs.rmSync(dir, { recursive: true, force: true });
  if (scratch) fs.rmSync(scratch, { recursive: true, force: true });
});

function git(cwd, ...args) {
  const result = spawnSync('git', args, {
    cwd,
    encoding: 'utf8',
    env: {
      ...process.env,
      GIT_AUTHOR_NAME: 'Floor Guard Test',
      GIT_AUTHOR_EMAIL: 'floor-guard@example.invalid',
      GIT_COMMITTER_NAME: 'Floor Guard Test',
      GIT_COMMITTER_EMAIL: 'floor-guard@example.invalid',
      GIT_CONFIG_GLOBAL: '/dev/null',
    },
  });
  assert.equal(result.status, 0, `git ${args.join(' ')} failed: ${result.stderr}`);
  return result.stdout;
}

function makeRepo() {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'agent-skills-floor-guard-fixture-'));
  sandboxes.push(root);
  git(root, 'init', '-q');
  fs.writeFileSync(path.join(root, 'app.js'), 'module.exports = 1;\n');
  fs.writeFileSync(
    path.join(root, 'app.test.js'),
    "const assert = require('assert');\nassert.equal(require('./app'), 1);\n",
  );
  fs.writeFileSync(path.join(root, 'CONSTRAINTS.md'), CONSTRAINTS);
  git(root, 'add', '.');
  git(root, 'commit', '-qm', 'baseline');
  return root;
}

function editConstraints(root, from, to) {
  const file = path.join(root, 'CONSTRAINTS.md');
  const text = fs.readFileSync(file, 'utf8');
  assert.ok(text.includes(from), `fixture CONSTRAINTS.md must contain ${JSON.stringify(from)}`);
  fs.writeFileSync(file, text.replace(from, to));
}

function commitFile(root, name, text) {
  fs.writeFileSync(path.join(root, name), text);
  git(root, 'add', name);
  git(root, 'commit', '-qm', `add ${name}`);
}

function runGuard(root, cwd = root) {
  return spawnSync(process.execPath, [guard, '--base', 'HEAD'], { cwd, encoding: 'utf8' });
}

const cases = [
  ['unchanged repository is clean', 0, () => {}],
  ['a suppression added to a tracked file is a violation', 1, (root) => {
    fs.writeFileSync(path.join(root, 'app.js'), '// @ts-ignore\nmodule.exports = 1;\n');
  }],
  ['a suppression in a new untracked file is a violation', 1, (root) => {
    fs.writeFileSync(path.join(root, 'new.js'), '// @ts-ignore\nmodule.exports = 1;\n');
  }],
  ['a skipped test in a new untracked file is a violation', 1, (root) => {
    fs.writeFileSync(path.join(root, 'new.test.js'), "test.skip('regression', () => {});\n");
  }],
  ['a suppression in a staged new file is a violation', 1, (root) => {
    fs.writeFileSync(path.join(root, 'new.js'), '// @ts-ignore\nmodule.exports = 1;\n');
    git(root, 'add', '-A');
  }],
  ['a deleted test file is a violation', 1, (root) => {
    fs.unlinkSync(path.join(root, 'app.test.js'));
  }],
  ['a staged deleted test file is a violation', 1, (root) => {
    fs.unlinkSync(path.join(root, 'app.test.js'));
    git(root, 'add', '-A');
  }],
  ['an assertion removed from a surviving test file is a violation', 1, (root) => {
    fs.writeFileSync(path.join(root, 'app.test.js'), "const assert = require('assert');\n");
  }],
  ['lowering a minimum is a violation', 1, (root) => {
    editConstraints(root, '| Coverage | >= 80% |', '| Coverage | >= 60% |');
  }],
  ['raising a minimum is silent', 0, (root) => {
    editConstraints(root, '| Coverage | >= 80% |', '| Coverage | >= 90% |');
  }],
  ['raising a maximum is a violation', 1, (root) => {
    editConstraints(root, '| Bundle | <= 200 KB |', '| Bundle | <= 300 KB |');
  }],
  ['lowering a maximum is silent', 0, (root) => {
    editConstraints(root, '| Bundle | <= 200 KB |', '| Bundle | <= 150 KB |');
  }],
  ['deleting one threshold from a rule is a violation', 1, (root) => {
    editConstraints(root, 'p95 under 200 ms and p99 under 900 ms.', 'p95 under 200 ms.');
  }],
  ['a number inserted before a threshold is silent', 0, (root) => {
    editConstraints(root, '| Coverage | >= 80% |', '| Coverage | per ADR 7, >= 80% |');
  }],
  ['adding a threshold to a rule is silent', 0, (root) => {
    editConstraints(root, '| Bundle | <= 200 KB |', '| Bundle | <= 200 KB, <= 60 KB gzipped |');
  }],
  ['a deleted floor rule is a violation', 1, (root) => {
    editConstraints(root, '- No skipped tests.\n', '');
  }],
  ['a new exception row is a violation', 1, (root) => {
    const file = path.join(root, 'CONSTRAINTS.md');
    fs.appendFileSync(file, '| W2 | temporary waiver | @owner | 2026-10-01 |\n');
  }],
];

for (const [name, expectedExit, mutate] of cases) {
  test(`floor guard: ${name}`, () => {
    const root = makeRepo();
    mutate(root);
    const result = runGuard(root);
    assert.equal(
      result.status, expectedExit,
      `expected exit ${expectedExit}, got ${result.status}\nstdout: ${result.stdout}\nstderr: ${result.stderr}`,
    );
  });
}

test('floor guard: a removed exception row is silent', () => {
  const root = makeRepo();
  editConstraints(root, '| W1 | no-explicit-any | @owner | 2026-11-01 |\n', '');
  const result = runGuard(root);
  assert.equal(result.status, 0, result.stderr);
});

test('floor guard: a missing merge base exits 2, never 0', () => {
  const root = makeRepo();
  const result = spawnSync(process.execPath, [guard, '--base', 'no-such-ref'], {
    cwd: root, encoding: 'utf8',
  });
  assert.equal(result.status, 2, result.stderr);
});

test('floor guard: a threshold with no readable direction is reported when it changes', () => {
  const root = makeRepo();
  editConstraints(root, '| W1 | no-explicit-any | @owner | 2026-11-01 |', '| W1 | no-explicit-any | @owner | 2027-11-01 |');
  const result = runGuard(root);
  assert.equal(result.status, 1, result.stderr);
  assert.match(result.stderr, /threshold-changed/);
});

test('floor guard: a renamed rule is reported as removed, with a note that its label may have changed', () => {
  const root = makeRepo();
  editConstraints(root, '| Coverage | >= 80% |', '| Code coverage | >= 80% |');
  const result = runGuard(root);
  assert.equal(result.status, 1, result.stderr);
  assert.match(result.stderr, /\[rule-removed\]/);
  assert.match(result.stderr, /переименование/);
});

test('floor guard: a threshold that loses its direction words is reported as removed, with a note saying so', () => {
  const root = makeRepo();
  editConstraints(root, '| Coverage | >= 80% |', '| Coverage | 80% |');
  const result = runGuard(root);
  assert.equal(result.status, 1, result.stderr);
  assert.match(result.stderr, /\[threshold-removed\]/);
  assert.match(result.stderr, /слова направления/);
});

// Inside a hunk every line is content. An added line that starts with `++` shows in the diff
// as `+++...`, and a removed line that starts with `--` as `---...`: neither is a file header.
test('floor guard: an added line that starts with ++ is still checked', () => {
  const root = makeRepo();
  fs.writeFileSync(
    path.join(root, 'app.js'),
    'let n = 0;\n++n; // eslint-disable-line no-plusplus\nmodule.exports = n;\n',
  );
  const result = runGuard(root);
  assert.equal(result.status, 1, result.stderr);
  assert.match(result.stderr, /\[silenced-checker\] app\.js:/);
});

test('floor guard: an added line that starts with "++ " does not rename the file for later hunks', () => {
  const root = makeRepo();
  commitFile(root, 'counter.test.js', [
    "const assert = require('assert');",
    'let n = 0;',
    'n += 1;',
    'const m = 2;',
    'assert.equal(n, 1);',
    'assert.equal(m, 2);',
    '',
  ].join('\n'));
  const file = path.join(root, 'counter.test.js');
  const text = fs.readFileSync(file, 'utf8');
  fs.writeFileSync(file, text.replace('n += 1;', '++ n;').replace('assert.equal(m, 2);\n', ''));
  const result = runGuard(root);
  assert.equal(result.status, 1, result.stderr);
  assert.match(result.stderr, /\[assertion-removed\] counter\.test\.js:/);
});

test('floor guard: a removed line that starts with -- is still checked', () => {
  const root = makeRepo();
  commitFile(root, 'countdown.test.js', [
    "const assert = require('assert');",
    'let n = 1;',
    '--n; assert.equal(n, 0);',
    '',
  ].join('\n'));
  const file = path.join(root, 'countdown.test.js');
  fs.writeFileSync(file, fs.readFileSync(file, 'utf8').replace('--n; assert.equal(n, 0);\n', ''));
  const result = runGuard(root);
  assert.equal(result.status, 1, result.stderr);
  assert.match(result.stderr, /\[assertion-removed\] countdown\.test\.js:/);
});

// `git ls-files` lists only the current directory's subtree, relative to it, while `git diff`
// covers the whole tree with paths from the top. Run from a subfolder, the guard has to see the
// same files, under the same names, as it does from the top.
test('floor guard: run from a subfolder, an untracked file outside it is still checked', () => {
  const root = makeRepo();
  fs.mkdirSync(path.join(root, 'sub'));
  fs.writeFileSync(path.join(root, 'new.js'), '// @ts-ignore\nmodule.exports = 1;\n');
  const result = runGuard(root, path.join(root, 'sub'));
  assert.equal(result.status, 1, result.stderr);
  assert.match(result.stderr, /\[silenced-checker\] new\.js:/);
});

test('floor guard: run from a subfolder, an untracked file inside it is named from the top', () => {
  const root = makeRepo();
  fs.mkdirSync(path.join(root, 'sub'));
  fs.writeFileSync(path.join(root, 'sub', 'new.js'), '// @ts-ignore\nmodule.exports = 1;\n');
  const result = runGuard(root, path.join(root, 'sub'));
  assert.equal(result.status, 1, result.stderr);
  assert.match(result.stderr, /\[silenced-checker\] sub\/new\.js:/);
});

test('floor guard: outside a git work tree exits 2, never 0', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'agent-skills-floor-guard-no-repo-'));
  sandboxes.push(dir);
  const result = runGuard(dir);
  assert.equal(result.status, 2, result.stderr);
});

// ── Наши случаи ──────────────────────────────────────────────────────────────────────────

function write(root, rel, text) {
  fs.mkdirSync(path.dirname(path.join(root, rel)), { recursive: true });
  fs.writeFileSync(path.join(root, rel), text);
}
function expectExit(name, code, mutate, check) {
  test(`наш случай: ${name}`, () => {
    const root = makeRepo();
    mutate(root);
    const r = runGuard(root);
    assert.equal(r.status, code, `expected ${code}, got ${r.status}\nstdout: ${r.stdout}\nstderr: ${r.stderr}`);
    if (check) check(r);
  });
}
const SMOKE = 'apps/web/scripts/smoke-list.ts';
const SMOKE_TEXT = "check(a === 1, 'a');\ncheck(b === 2, 'b');\nassert(c, 'c');\n";

expectExit('удалённый smoke-скрипт - нарушение', 1, (root) => {
  commitFile(root, 'placeholder', ''); write(root, SMOKE, SMOKE_TEXT);
  git(root, 'add', '-A'); git(root, 'commit', '-qm', 'smoke');
  fs.unlinkSync(path.join(root, SMOKE));
}, (r) => assert.match(r.stderr, /\[test-deleted\] apps\/web\/scripts\/smoke-list\.ts/));
expectExit('проверка в smoke перенесена в другое место - тихо', 0, (root) => {
  write(root, SMOKE, SMOKE_TEXT); git(root, 'add', '-A'); git(root, 'commit', '-qm', 'smoke');
  write(root, SMOKE, "assert(c, 'c');\nconst x = 1;\ncheck(a === 1, 'a');\ncheck(b === 2, 'b');\n");
});
expectExit('в smoke стало меньше check() - нарушение', 1, (root) => {
  write(root, SMOKE, SMOKE_TEXT); git(root, 'add', '-A'); git(root, 'commit', '-qm', 'smoke');
  write(root, SMOKE, "check(a === 1, 'a');\nassert(c, 'c');\n");
}, (r) => assert.match(r.stderr, /\[assertion-removed\].*меньше на 1/));
expectExit('.only в тесте - нарушение', 1, (root) => write(root, 'list.spec.ts', "test.only('x', () => {});\n"));
expectExit('Go: t.Skip в _test.go - нарушение', 1, (root) => write(root, 'pkg/run_test.go', 'func TestX(t *testing.T) {\n\tt.Skip("flaky")\n}\n'));
expectExit('Go: //nolint - нарушение', 1, (root) => write(root, 'pkg/run.go', 'x := f() //nolint:errcheck\n'));
expectExit('Go: panic("not implemented") - нарушение', 1, (root) => write(root, 'pkg/run.go', 'func F() { panic("not implemented") }\n'));
expectExit('Python: except Exception: pass - нарушение', 1, (root) => write(root, 'tools/a.py', 'try:\n    f()\nexcept Exception: pass\n'));
expectExit('Python: raise NotImplementedError - нарушение', 1, (root) => write(root, 'tools/a.py', 'def f():\n    raise NotImplementedError\n'));
expectExit('TS: пустой catch {} - нарушение', 1, (root) => write(root, 'lib/a.ts', 'try { f() } catch {}\n'));
expectExit('tsconfig: "strict": false - нарушение', 1, (root) => write(root, 'apps/web/tsconfig.json', '{\n  "compilerOptions": {\n    "strict": false\n  }\n}\n'),
  (r) => assert.match(r.stderr, /\[checker-config-weakened\]/));
expectExit('eslint: правило выключено - нарушение', 1, (root) => write(root, 'eslint.config.mjs', "export default [{ rules: {\n  'no-console': 'off',\n} }];\n"));
expectExit('обычный конфиг с нулём - тихо', 0, (root) => write(root, 'config.json', '{\n  "retries": 0,\n  "debug": "off"\n}\n'));
expectExit('package.json: test || true - нарушение', 1, (root) => write(root, 'package.json', '{\n  "scripts": {\n    "test": "vitest run || true"\n  }\n}\n'),
  (r) => assert.match(r.stderr, /\[check-forced-green\]/));
expectExit('workflow: continue-on-error: true - нарушение', 1, (root) => write(root, '.github/workflows/ci.yml', 'jobs:\n  t:\n    steps:\n      - run: pnpm test\n        continue-on-error: true\n'));
expectExit('документация с @ts-ignore и .skip - тихо', 0, (root) => write(root, 'docs/guide.md', 'Не пиши `// @ts-ignore` и `test.skip(`.\n'));
expectExit('вендорный min.js с eslint-disable - тихо', 0, (root) => write(root, 'web/vendor/three.min.js', '/* eslint-disable */var a=1;\n'));
expectExit('новый TODO - заметка, не нарушение', 0, (root) => write(root, 'lib/a.ts', '// TODO: вынести в настройки\nexport const a = 1;\n'),
  (r) => assert.match(r.stdout, /заметка \[todo-added\] lib\/a\.ts:1/));
test('наш случай: путь из .constraintsignore владельца не проверяется', () => {
  const root = makeRepo();
  commitFile(root, '.constraintsignore', '# сгенерированный код\ngen/**\n');
  write(root, 'gen/api.ts', '// @ts-nocheck\nexport {};\n');
  const r = runGuard(root);
  assert.equal(r.status, 0, r.stderr);
});
expectExit('ветка дописала путь в .constraintsignore - нарушение', 1, (root) => {
  write(root, '.constraintsignore', 'lib/**\n');
  write(root, 'lib/a.ts', '// @ts-ignore\nexport {};\n');
}, (r) => assert.match(r.stderr, /\[ignore-widened\] \.constraintsignore:1/));
expectExit('длинный токен в строке не печатается', 1, (root) => write(root, 'lib/k.ts', "const k = 'tok_test_ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789'; // @ts-ignore\n"),
  (r) => { assert.doesNotMatch(r.stderr, /ABCDEFGHIJKLMNOPQRSTUVWXYZ/); assert.match(r.stderr, /\*\*\*/); });
test('наш случай: --head проверяет замороженный sha и не видит грязное рабочее дерево', () => {
  const root = makeRepo();
  commitFile(root, 'lib.js', 'module.exports = 2;\n');
  fs.writeFileSync(path.join(root, 'app.js'), '// @ts-ignore\nmodule.exports = 1;\n');
  const frozen = spawnSync(process.execPath, [guard, '--base', 'HEAD~1', '--head', 'HEAD'], { cwd: root, encoding: 'utf8' });
  assert.equal(frozen.status, 0, frozen.stderr);
  const live = spawnSync(process.execPath, [guard, '--base', 'HEAD~1'], { cwd: root, encoding: 'utf8' });
  assert.equal(live.status, 1, live.stderr);
});
test('наш случай: --head на несуществующий sha - код 2', () => {
  const root = makeRepo();
  const r = spawnSync(process.execPath, [guard, '--base', 'HEAD', '--head', 'deadbeef'], { cwd: root, encoding: 'utf8' });
  assert.equal(r.status, 2, r.stderr);
});
expectExit('@ts-expect-error в smoke-тесте - проверка типа, тихо', 0, (root) => write(root, 'apps/web/scripts/smoke-types.ts', "// @ts-expect-error - 37 не входит в размеры\nnormalize(37);\n"));
expectExit('@ts-expect-error в рабочем коде - нарушение', 1, (root) => write(root, 'lib/a.ts', '// @ts-expect-error\nconst x: number = "a";\n'));
expectExit('Go: t.Skip("git unavailable") - заметка, не нарушение', 0, (root) => write(root, 'internal/git/trunk_test.go', 'if _, err := exec.LookPath("git"); err != nil {\n\tt.Skip("git unavailable")\n}\n'),
  (r) => assert.match(r.stdout, /заметка \[env-skip\]/));
expectExit('vitest: it.skipIf(...) - заметка, не нарушение', 0, (root) => write(root, 'lib/a.test.ts', "it.skipIf(process.platform === 'win32')('posix', () => {});\n"));
expectExit('Go: t.Skip("TODO fix later") - нарушение', 1, (root) => write(root, 'pkg/x_test.go', 'func TestY(t *testing.T) {\n\tt.Skip("TODO fix later")\n}\n'));
expectExit('Playwright: test.skip(условие, причина) - заметка', 0, (root) => write(root, 'e2e/a.spec.ts', "test.skip(process.platform === 'darwin', 'macOS');\n"));
expectExit('Playwright: test.skip() без условия - нарушение', 1, (root) => write(root, 'e2e/a.spec.ts', "test('x', () => {\n  test.skip();\n});\n"));
expectExit('vitest: it.skip("имя", ...) - нарушение', 1, (root) => write(root, 'lib/a.test.ts', "it.skip('считает итог', () => {});\n"));
expectExit('Go: t.Skipf("bwrap не установлен") - заметка', 0, (root) => write(root, 'internal/a_test.go', 't.Skipf("bwrap на этом хосте не установлен: %v", err)\n'));
expectExit('свойство rule.skip в тестовом двойнике - тихо', 0, (root) => write(root, 'tests/fake_api.py', 'if rule.skip > 0:\n    rule.skip -= 1\n'));
// ── Имена файлов и атрибуты git (перепроверка 21.10.2026) ─────────────────────────────
expectExit('.gitattributes «*.ts -diff» не прячет находку', 1, (root) => {
  commitFile(root, '.gitattributes', '*.ts -diff\n');
  write(root, 'lib/a.ts', '// @ts-ignore\nexport const a = 1;\n');
}, (r) => assert.match(r.stderr, /\[silenced-checker\] lib\/a\.ts:1/));
expectExit('новый файл с пробелом в имени проверяется', 1, (root) => write(root, 'lib/a b.ts', '// @ts-ignore\nexport {};\n'),
  (r) => assert.match(r.stderr, /\[silenced-checker\] lib\/a b\.ts:1/));
test('наш случай: изменённый отслеживаемый файл с пробелом в имени проверяется', () => {
  const root = makeRepo();
  commitFile(root, 'a b.ts', 'export {};\n');
  fs.writeFileSync(path.join(root, 'a b.ts'), '// @ts-ignore\nexport {};\n');
  const r = runGuard(root);
  assert.equal(r.status, 1, r.stderr);
  assert.match(r.stderr, /\[silenced-checker\] a b\.ts:1/);
});
expectExit('кириллица в имени нового файла', 1, (root) => write(root, 'инструменты/проверка.ts', '// @ts-ignore\nexport {};\n'),
  (r) => assert.match(r.stderr, /\[silenced-checker\] инструменты\/проверка\.ts:1/));
test('наш случай: кириллица в имени отслеживаемого файла', () => {
  const root = makeRepo();
  commitFile(root, 'проверка.ts', 'export {};\n');
  fs.writeFileSync(path.join(root, 'проверка.ts'), '// @ts-ignore\nexport {};\n');
  const r = runGuard(root);
  assert.equal(r.status, 1, r.stderr);
  assert.match(r.stderr, /\[silenced-checker\] проверка\.ts:1/);
});
expectExit('кавычка в имени файла', 1, (root) => write(root, 'lib/a"b.ts', '// @ts-ignore\nexport {};\n'),
  (r) => assert.match(r.stderr, /\[silenced-checker\] lib\/a"b\.ts:1/));
// ── Состояние git задаёт проверяемый (финальное ревью ветки, 21.10.2026) ─────────────────
expectExit('color.diff=always в настройках репозитория не прячет находку', 1, (root) => {
  git(root, 'config', 'color.diff', 'always'); git(root, 'config', 'color.ui', 'always');
  write(root, 'lib/a.ts', '// @ts-ignore\nexport const a = 1;\n');
}, (r) => assert.match(r.stderr, /\[silenced-checker\] lib\/a\.ts:1/));
expectExit('diff.noprefix и diff.relative в настройках не прячут находку', 1, (root) => {
  git(root, 'config', 'diff.noprefix', 'true'); git(root, 'config', 'diff.mnemonicPrefix', 'true'); git(root, 'config', 'diff.relative', 'true');
  fs.writeFileSync(path.join(root, 'app.js'), '// @ts-ignore\nmodule.exports = 1;\n');
}, (r) => assert.match(r.stderr, /\[silenced-checker\] app\.js:1/));
expectExit('.constraintsignore из рабочего дерева, спрятанный в info/exclude, не исключает', 1, (root) => {
  write(root, '.constraintsignore', '**\n');
  fs.appendFileSync(path.join(root, '.git', 'info', 'exclude'), '.constraintsignore\nlib/\n');
  write(root, 'lib/a.ts', '// @ts-ignore\nexport const a = 1;\n');
}, (r) => assert.match(r.stderr, /\[silenced-checker\] lib\/a\.ts:1/));
test('наш случай: assume-unchanged прячет правку - нарушение index-hidden', () => {
  const root = makeRepo();
  fs.writeFileSync(path.join(root, 'app.js'), '// @ts-ignore\nmodule.exports = 1;\n');
  git(root, 'update-index', '--assume-unchanged', 'app.js');
  const r = runGuard(root);
  assert.equal(r.status, 1, r.stderr);
  assert.match(r.stderr, /\[index-hidden\] app\.js/);
});
test('наш случай: skip-worktree прячет правку - нарушение index-hidden', () => {
  const root = makeRepo();
  git(root, 'update-index', '--skip-worktree', 'app.js');
  fs.writeFileSync(path.join(root, 'app.js'), '// @ts-ignore\nmodule.exports = 1;\n');
  const r = runGuard(root);
  assert.equal(r.status, 1, r.stderr);
  assert.match(r.stderr, /\[index-hidden\] app\.js/);
});
expectExit('новое правило .gitignore - заметка, не нарушение', 0, (root) => {
  commitFile(root, '.gitignore', 'node_modules/\n');
  fs.appendFileSync(path.join(root, '.gitignore'), 'src/hidden.ts\n');
}, (r) => assert.match(r.stdout, /заметка \[gitignore-widened\] \.gitignore:2/));
expectExit('файл секретов рабочей копии в info/exclude не читается и не печатается', 0, (root) => {
  fs.appendFileSync(path.join(root, '.git', 'info', 'exclude'), 'config/dev.vars\n');
  write(root, 'config/dev.vars', 'API_TOKEN=supersecretvalue_supersecretvalue\n');
}, (r) => { assert.doesNotMatch(r.stdout + r.stderr, /supersecret/); });
