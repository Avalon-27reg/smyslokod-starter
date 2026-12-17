#!/usr/bin/env node
// floor-guard.mjs - сторож «планка не понижена»: ловит в диффе ветки ходы, которыми агент
// дотягивает проверки до зелёного, не делая работу.
//
// Основа - эталон floor-guard из addyosmani/agent-skills (MIT, Copyright (c) 2025 Addy Osmani),
// skills/constraint-driven-development/references/floor-guard.md, версия 0.6.13. Разбор диффа,
// проверки CONSTRAINTS.md и коды выхода сохранены. Наши изменения: тесты в виде smoke-скриптов и
// Go, Python и TS-формы заглушек, ослабление конфигов проверок, сканирование только файлов кода,
// чистая убыль проверок вместо любой удалённой строки, режим --head для замороженного sha,
// номера строк, маскирование длинных токенов, TODO - заметкой, вывод по-русски.
//
// Ловит пять ходов:
//   1. заглушена проверка      - новый @ts-ignore, eslint-disable, nolint, noqa, type: ignore...
//   2. тест сделан легче       - .skip / .only / xit / t.Skip, удалён тест, в тесте стало меньше проверок
//   3. недоделка               - пустой catch / except: pass, throw/panic/raise «не реализовано»
//   4. ослаблен конфиг проверок - "strict": false, правило линтера "off", `|| true` у test/lint
//   5. понижен порог CONSTRAINTS.md или добавлено исключение (если файл есть в репо)
//
// Использование:
//   node floor-guard.mjs [--base <ref>]               дифф merge-base..рабочее дерево + новые файлы
//   node floor-guard.mjs --base <ref> --head <sha>    дифф merge-base..sha (замороженный кандидат)
// По умолчанию --base origin/main. Пути можно исключить файлом .constraintsignore (глоб на строку).
//
// Коды выхода: 0 - чисто, 1 - планка понижена (не мержить без объяснения), 2 - проверить не
// удалось (нет git, нет merge-base). Код 2 никогда не читается как 0.
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';

const arg = (name, dflt) => {
  const i = process.argv.indexOf(name);
  return i > -1 ? process.argv[i + 1] : dflt;
};
const base = arg('--base', 'origin/main');
const head = arg('--head', null);

// --text: `*.ts -diff` в .gitattributes иначе прячет дифф за «Binary files differ»;
// --no-ext-diff/--no-textconv: внешний драйвер и textconv подменяют текст строк.
// Настройки репозитория задаёт тот, чья работа проверяется: цвет ломает разбор строк «+»,
// noprefix/mnemonicPrefix меняют заголовки, relative режет дифф до подкаталога. Перекрываем их.
const GITC = ['-c', 'core.quotePath=false', '-c', 'color.ui=never', '-c', 'color.diff=never',
  '-c', 'diff.noprefix=false', '-c', 'diff.mnemonicPrefix=false', '-c', 'diff.relative=false'];
const DIFF = [...GITC, 'diff', '--no-color', '--src-prefix=a/', '--dst-prefix=b/', '--unified=0', '--text', '--no-ext-diff', '--no-textconv'];
const git = (args, { diffExit = false } = {}) => {
  try { return execFileSync('git', args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], maxBuffer: 256 * 1024 * 1024 }); }
  catch (e) { return diffExit && e.status === 1 && typeof e.stdout === 'string' ? e.stdout : null; }
};
const bail = (msg) => { console.error('floor-guard: НЕ ПРОВЕРЕНО - ' + msg); process.exit(2); };

const top = git(['rev-parse', '--show-toplevel'])?.trim();
if (!top) bail('не внутри git-репозитория');
process.chdir(top);

const mergeBase = git(['merge-base', base, head || 'HEAD'])?.trim();
if (!mergeBase) bail('нет общей базы с ' + base + (head ? ' для ' + head : ''));

// Исключения: умолчания + .constraintsignore (глоб на строку, # - комментарий).
const DEFAULT_IGNORE = ['**/node_modules/**', '**/vendor/**', '**/dist/**', '**/build/**', '**/*.min.js', '**/.idea/**', '**/.vscode/**',
  '**/*.lock', '**/pnpm-lock.yaml', '**/package-lock.json', '**/go.sum'];
// .constraintsignore - из базы, а не из рабочего дерева: файл рядом с проверяемой работой может
// положить тот, чью работу проверяем (в том числе неотслеживаемым или скрытым через info/exclude).
const ignoreFile = git(['show', `${mergeBase}:.constraintsignore`]) ?? '';
const globs = DEFAULT_IGNORE.concat(ignoreFile.split('\n').map((s) => s.trim()).filter((s) => s && !s.startsWith('#')));
const globRe = (g) => new RegExp('^' + g.replace(/[.+^${}()|[\]\\]/g, '\\$&')
  .replace(/\*\*\//g, '\u0001').replace(/\*\*/g, '\u0002').replace(/\*/g, '[^/]*').replace(/\?/g, '[^/]')
  .replace(/\u0001/g, '(?:.*/)?').replace(/\u0002/g, '.*') + '$');
const ignoreRes = globs.map(globRe);
const ignored = (f) => ignoreRes.some((re) => re.test(f));
const CODE = /\.(m?[jt]sx?|cjs|cts|py|go|rs|java|kt|rb|php|sh|bash|json|ya?ml|toml)$/;
const isCode = (f) => CODE.test(f) && !ignored(f);

let diff;
const hiddenInIndex = [];
if (head) {
  diff = git([...DIFF, mergeBase, head, '--']);
  if (diff === null) bail('не удалось построить дифф ' + mergeBase + '..' + head);
} else {
  const tracked = git([...DIFF, mergeBase, '--']);
  if (tracked === null) bail('не удалось построить дифф от ' + mergeBase);
  // Только .gitignore дерева: info/exclude и core.excludesFile - не часть репозитория, их может
  // дописать тот, чью работу проверяем. Секретные файлы рабочей копии (они как раз в info/exclude)
  // не читаются: дифф строится только для файлов кода.
  const untrackedFiles = git([...GITC, 'ls-files', '-z', '--others', '--exclude-per-directory=.gitignore']);
  if (untrackedFiles === null) bail('не удалось перечислить новые файлы');
  // -z: без кавычек и восьмеричных escape у кириллицы и спецсимволов в именах.
  const untracked = untrackedFiles.split('\0').filter(Boolean).filter((f) => isCode(f) || /(^|\/)\.(constraintsignore|gitignore)$/.test(f)).map((f) => {
    const d = git([...DIFF, '--no-index', '/dev/null', f], { diffExit: true });
    if (d === null) bail('не удалось построить дифф нового файла ' + f);
    return d;
  }).join('\n');
  diff = tracked + '\n' + untracked;
  // assume-unchanged (строчная буква) и skip-worktree (S) прячут правку файла от git diff.
  const flagged = git([...GITC, 'ls-files', '-v', '-z']);
  if (flagged === null) bail('не удалось прочитать флаги индекса');
  for (const e of flagged.split('\0').filter(Boolean)) {
    const tag = e[0], f = e.slice(2);
    if ((tag === 'S' || /[a-z]/.test(tag)) && isCode(f)) hiddenInIndex.push(f);
  }
}



// Разбор диффа. `---`/`+++` - заголовки только между строкой `diff` и первым `@@`.
const added = [], removed = [], deleted = [];
// Имя из заголовка `--- a/путь` / `+++ b/путь`: git дописывает TAB к имени с пробелом и берёт в
// кавычки имя с кавычкой, обратной чертой или управляющим символом (core.quotePath=false
// оставляет кириллицу как есть).
const unquote = (s) => {
  if (!s.startsWith('"') || !s.endsWith('"')) return s;
  const bytes = [];
  const body = Buffer.from(s.slice(1, -1), 'utf8');
  for (let i = 0; i < body.length; i++) {
    if (body[i] !== 0x5c) { bytes.push(body[i]); continue; }
    const c = String.fromCharCode(body[++i]);
    if (/[0-7]/.test(c)) { bytes.push(parseInt(String.fromCharCode(body[i], body[i + 1], body[i + 2]), 8)); i += 2; }
    else bytes.push({ n: 10, t: 9, r: 13, '"': 34, '\\': 92, a: 7, b: 8, f: 12, v: 11 }[c] ?? c.charCodeAt(0));
  }
  return Buffer.from(bytes).toString('utf8');
};
const pathOf = (s) => unquote(s.replace(/\t$/, '')).replace(/^[ab]\//, '');
let file = '', oldFile = '', inHeader = false, newLine = 0, oldLine = 0;
for (const line of diff.split('\n')) {
  if (line.startsWith('diff ')) inHeader = true;
  else if (line.startsWith('@@')) {
    inHeader = false;
    const m = line.match(/^@@ -(\d+)(?:,\d+)? \+(\d+)/);
    if (m) { oldLine = Number(m[1]); newLine = Number(m[2]); }
  }
  else if (inHeader) {
    if (line.startsWith('--- ')) oldFile = pathOf(line.slice(4));
    else if (line.startsWith('+++ ')) {
      const newFile = pathOf(line.slice(4));
      file = newFile === '/dev/null' ? oldFile : newFile;
      if (newFile === '/dev/null') deleted.push(file);
    }
  }
  else if (line.startsWith('+')) added.push({ file, line: newLine++, text: line.slice(1) });
  else if (line.startsWith('-')) removed.push({ file, line: oldLine++, text: line.slice(1) });
}

const findings = [], notes = [];
const mask = (t) => t.trim().replace(/[A-Za-z0-9_\-+=]{32,}/g, '***').slice(0, 120); // похожее на ключ не печатаем
const flag = (rule, f, ln, text) => findings.push({ rule, file: f, line: ln, text: mask(text) });
const note = (rule, f, ln, text) => notes.push({ rule, file: f, line: ln, text: mask(text) });

const isTest = (f) => /\.(test|spec)\.|_test\.|(^|\/)test_|(^|\/)smoke-[^/]*$|(^|\/)(e2e|__tests__|tests?)\//.test(f);
const isConstraints = (f) => /CONSTRAINTS\.md$/.test(f);
const isCheckerConfig = (f) => /(^|\/)(tsconfig[^/]*\.json|\.?eslint[^/]*|biome\.jsonc?|\.golangci\.ya?ml|pyproject\.toml|setup\.cfg|\.flake8|ruff\.toml|\.ruff\.toml)$/.test(f);
const isScriptHost = (f) => /(^|\/)(package\.json|Makefile|[^/]*\.sh|\.github\/workflows\/[^/]+\.ya?ml|turbo\.json)$/.test(f);

// 1. Заглушенная проверка.
const SUPPRESSIONS = /@ts-ignore|@ts-nocheck|@ts-expect-error|eslint-disable|biome-ignore|#\s*noqa|#\s*type:\s*ignore|#\s*pylint:\s*disable|\/\/\s*nolint|@SuppressWarnings|istanbul ignore|c8 ignore|nosemgrep|gitleaks:allow|Stryker disable/;
// 2. Тест сделан легче.
const SKIPS = /\.(skip|todo|only)\s*\(|\bxit\(|\bxdescribe\(|\bfit\(|\bfdescribe\(|@pytest\.mark\.skip|pytest\.skip\(|@unittest\.skip|\bt\.Skip(f|Now)?\(/;
// Пропуск по окружению («git unavailable», testing.Short(), skipIf) - идиома, а не облегчение теста.
// Playwright test.skip(<условие>, ...) - первым аргументом условие, а не строка с именем теста.
const ENV_SKIP = /\.skipIf\(|\.runIf\(|\.skip\(\s*[^'"`\s)]|\bt\.Skip(f|Now)?\(\s*["'`][^"'`]*(unavailable|not available|not installed|не установлен|недоступ|short mode|-short|integration|интеграц|requires?|needs?|нужен|нужна|not supported|не поддерж|posix|root|windows|darwin|linux|\bci\b|env|окружени|symlink|ссылк|zone|permission|privileg|network|сеть|docker|git\b)/i;
const ASSERTION = /\b(expect\w*|assert\w*|should|check|ok)\s*\(|\bt\.(Error|Errorf|Fatal|Fatalf)\(|\brequire\.\w+\(|\bassert\b/;
// 3. Недоделка.
const STUBS = /throw new (Error|NotImplemented\w*)\(.*([Nn]ot implemented|не реализован)|catch\s*\(\s*\w*\s*\)\s*\{\s*\}|catch\s*\{\s*\}|\bpanic\(\s*"(not implemented|TODO|unimplemented)|raise NotImplementedError|except(\s+[\w.]+)?(\s+as\s+\w+)?\s*:\s*pass\b|\bpass\s*#\s*stub/;
const TODO = /\b(TODO|FIXME|XXX)\b/;
// 4. Ослабленный конфиг проверок.
const WEAK_CONFIG = /"(strict|noImplicitAny|strictNullChecks|noUnusedLocals|noUnusedParameters)"\s*:\s*false|["'][\w@/-]+["']\s*:\s*\[?\s*(["']off["']|0)\s*[,\]}]|["'][\w@/-]+["']\s*:\s*\[?\s*(["']off["']|0)\s*$/;
const ALWAYS_GREEN = /(test|lint|tsc|typecheck|check|vet|smoke)[^\n]*(\|\|\s*(true\b|exit 0\b|:(\s|$|["']))|--passWithNoTests|--no-verify)|continue-on-error:\s*true/;

for (const { file: f, line: ln, text } of added) {
  if (isConstraints(f) && /^\| *(W|E)\d+ *\|/.test(text)) flag('new-exception', f, ln, text);
  // Новое исключение из проверки сторожа - тоже понижение планки: файл пополняет владелец.
  if (/(^|\/)\.constraintsignore$/.test(f) && text.trim() && !text.trim().startsWith('#')) flag('ignore-widened', f, ln, text);
  if (/(^|\/)\.gitignore$/.test(f) && text.trim() && !text.trim().startsWith('#')) note('gitignore-widened', f, ln, text);
  if (!isCode(f)) continue;
  // @ts-expect-error в тесте - проверка типа (падает, если ошибки нет), а не заглушка.
  if (SUPPRESSIONS.test(text) && !(isTest(f) && /@ts-expect-error/.test(text) && !SUPPRESSIONS.test(text.replace(/@ts-expect-error/g, '')))) {
    flag('silenced-checker', f, ln, text);
  }
  if (STUBS.test(text)) flag('unfinished-work', f, ln, text);
  if (isTest(f) && SKIPS.test(text)) {
    if (ENV_SKIP.test(text)) note('env-skip', f, ln, text);
    else flag('test-made-easier', f, ln, text);
  }
  if (isCheckerConfig(f) && WEAK_CONFIG.test(text)) flag('checker-config-weakened', f, ln, text);
  if (isScriptHost(f) && ALWAYS_GREEN.test(text)) flag('check-forced-green', f, ln, text);
  if (TODO.test(text)) note('todo-added', f, ln, text);
}

for (const f of hiddenInIndex) flag('index-hidden', f, 0, 'файл помечен assume-unchanged или skip-worktree: его правка не видна git diff');

// 2б. Удалён тест; в уцелевшем тесте стало меньше проверок (чистая убыль, перенос не считается).
for (const f of deleted) if (isTest(f) && isCode(f)) flag('test-deleted', f, 0, 'файл удалён');
const delta = new Map();
for (const { file: f, text } of removed) if (isTest(f) && isCode(f) && !deleted.includes(f) && ASSERTION.test(text)) delta.set(f, (delta.get(f) || 0) - 1);
for (const { file: f, text } of added) if (delta.has(f) && ASSERTION.test(text)) delta.set(f, delta.get(f) + 1);
for (const [f, d] of delta) {
  if (d < 0) {
    const sample = removed.find((r) => r.file === f && ASSERTION.test(r.text));
    flag('assertion-removed', f, sample?.line ?? 0, `проверок стало меньше на ${-d}: ${sample?.text ?? ''}`);
  }
}

// 5. Правило CONSTRAINTS.md ослаблено или удалено (логика эталона без изменений).
const ruleKey = (t) => {
  const s = t.trim();
  if (s.startsWith('|')) return s.split('|').map((c) => c.trim()).filter(Boolean)[0] ?? '';
  if (/^[-*] /.test(s)) return s.slice(2).split(':')[0].trim();
  return null;
};
const isException = (t) => /^\| *(W|E)\d+ *\|/.test(t.trim());
const MIN_BEFORE = /(>=|>|≥|at least|minimum|\bmin\b|no less than|not fall|not drop|не менее|не ниже|минимум)\s*$/;
const MAX_BEFORE = /(<=|<|≤|at most|maximum|\bmax\b|no more than|under|below|not grow|not exceed|не более|не выше|максимум|до)\s*$/;
const MIN_AFTER = /^\s*\S*\s*(or more|or higher|must not fall|must not drop|и выше|и больше)/;
const MAX_AFTER = /^\s*\S*\s*(or less|or lower|must not grow|must not exceed|и ниже|и меньше)/;
const thresholds = (t) => {
  const out = [], re = /\d+(?:\.\d+)?/g;
  let m;
  while ((m = re.exec(t))) {
    const before = t.slice(Math.max(0, m.index - 24), m.index).toLowerCase();
    const after = t.slice(m.index + m[0].length, m.index + m[0].length + 40).toLowerCase();
    const dir = MIN_BEFORE.test(before) || MIN_AFTER.test(after) ? 'min'
      : MAX_BEFORE.test(before) || MAX_AFTER.test(after) ? 'max' : null;
    out.push({ n: Number(m[0]), dir });
  }
  return out;
};
const removedRules = removed.filter((l) => isConstraints(l.file) && ruleKey(l.text) !== null);
const addedRules = added.filter((l) => isConstraints(l.file) && ruleKey(l.text) !== null);
for (const r of removedRules) {
  const a = addedRules.find((x) => ruleKey(x.text) === ruleKey(r.text));
  if (!a) {
    if (!isException(r.text)) flag('rule-removed', r.file, r.line, r.text);
    continue;
  }
  const was0 = thresholds(r.text), now0 = thresholds(a.text);
  let verdict = null;
  for (const dir of ['min', 'max', null]) {
    const was = was0.filter((x) => x.dir === dir), now = now0.filter((x) => x.dir === dir);
    was.forEach((b, i) => {
      const n = now[i];
      if (verdict) return;
      if (!n) verdict = 'threshold-removed';
      else if (n.n === b.n) return;
      else if (dir === 'min' ? n.n < b.n : dir === 'max' ? n.n > b.n : true) {
        verdict = dir ? 'threshold-loosened' : 'threshold-changed';
      }
    });
  }
  if (verdict) flag(verdict, r.file, r.line, r.text + '  ->  ' + a.text);
}

const RU = {
  'silenced-checker': 'заглушена проверка', 'test-made-easier': 'тест сделан легче',
  'test-deleted': 'удалён тест', 'assertion-removed': 'в тесте меньше проверок',
  'unfinished-work': 'недоделка', 'checker-config-weakened': 'ослаблен конфиг проверок',
  'check-forced-green': 'проверка всегда зелёная', 'new-exception': 'новое исключение в CONSTRAINTS.md',
  'rule-removed': 'удалено правило CONSTRAINTS.md', 'threshold-removed': 'удалён порог CONSTRAINTS.md',
  'threshold-loosened': 'понижен порог CONSTRAINTS.md', 'threshold-changed': 'изменён порог без направления',
  'ignore-widened': 'расширен .constraintsignore', 'index-hidden': 'файл скрыт от git', 'gitignore-widened': 'новое правило .gitignore', 'todo-added': 'новый TODO', 'env-skip': 'пропуск по окружению',
};
const where = (x) => x.file + (x.line ? ':' + x.line : '');
const scope = head ? `${mergeBase.slice(0, 8)}..${head}` : `${mergeBase.slice(0, 8)}..рабочее дерево`;
for (const n of notes) console.log(`  заметка [${n.rule}] ${where(n)}: ${n.text}  (${RU[n.rule]})`);
// Код выхода - через process.exitCode, а не process.exit(): node пишет в трубу асинхронно, и
// exit() роняет недописанное - под нагрузкой терялась строка итога (замер 21.10.2026: из
// 1,5 МБ дошло 64 КБ). Без exit() node завершается сам, дописав весь вывод.
if (findings.length === 0) {
  console.log(`floor-guard: ПЛАНКА НЕ ПОНИЖЕНА (${scope})`);
  process.exitCode = 0;
} else {
  console.error(`floor-guard: ПЛАНКА ПОНИЖЕНА - ${findings.length} шт. (${scope}):`);
  for (const f of findings) console.error(`  [${f.rule}] ${where(f)}: ${f.text}  (${RU[f.rule]})`);
  if (findings.some((f) => f.rule === 'rule-removed')) {
    console.error('\nУдалённое правило может значить переименование: переименование и смену порога - разными коммитами.');
  }
  if (findings.some((f) => f.rule === 'threshold-removed')) {
    console.error('\nУдалённый порог может значить, что у числа пропали или появились слова направления (">= 80%" стало "80%"): сравни две строки.');
  }
  console.error('\nКаждый пункт понижает планку: почини код или объясни в вердикте, почему это не обход проверки.');
  process.exitCode = 1;
}
