# Plan: [Name]
**Spec:** specs/YYYY-MM-DD-<name>.md
**Источник замысла:** plans/YYYY-MM-DD-<name>-zamysel.md (если был гриллинг, иначе строку убрать)
**Status:** planning | in_progress | completed

## Challenge Log
**Problem:** [1-2 sentences]
**Chosen solution:** [approach]
**Alternatives considered:**
1. [Alternative A] — rejected because [reason]
2. [Alternative B] — rejected because [reason]
**Why chosen solution is better:** [justification]

## Problems

| # | Problem | Solution | Status |
|---|---------|----------|--------|
| 1 | ... | ... | pending |

## Варианты интерфейса

Заполняется, если план фиксирует общий модуль, таблицу или колонку БД, публичный экшен или API, формат данных. 2-3 радикально разных варианта: сигнатура или схема, пример вызова, что спрятано внутри, сколько файлов тронет второй потребитель. Выбор - одна строка с причиной.

## Phases

Phase status is the marker in the heading: `[ ]` open, `[x]` done and verified. Plan executors (`plan-execute`) find a phase only by a heading that carries the marker.

### [ ] Phase 1: [Name]
- **Files:** [specific list]
- **Changes:** [what exactly changes]
- **TDD:** [which tests to write first]
- **Gates:** tsc ✅ | pytest ✅ | lint ✅
- **Impact:** [what other modules could be affected]
- **Prompt for launch:**
  ```
  Read plans/YYYY-MM-DD-xxx.md, Phase 1.
  Read spec at specs/YYYY-MM-DD-xxx.md.
  Implement according to plan. Start with tests.
  Do not modify files outside of: [list].
  After completing:
  1. Self-audit against spec (every acceptance criterion covered?)
  2. Verify bugs are real (not cosmetic fixes)
  3. Impact analysis (did we break anything else?)
  4. Run all tier 1 gates
  ```

### [ ] Phase 2: [Name]
...

## Changelog

| Date | Phase | Changes |
|------|-------|---------|
