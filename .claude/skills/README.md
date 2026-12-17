# .claude/skills/ - 15 готовых скиллов проекта

Скилл - это пошаговая инструкция-процедура для агента в папке `<имя>/SKILL.md`. Claude Code подгружает их автоматически по `description`; Codex, Google Antigravity и Qwen Code читают `SKILL.md` как обычную инструкцию (см. `AGENTS.md`).

## 1. Старт и планирование

| Скилл | Когда вызывать | Источник / лицензия |
|---|---|---|
| [`project-bootstrap/`](./project-bootstrap/SKILL.md) | Старт проекта по идее, коду или архитектуре: ядро `business/INDEX.md`, стек, первый план | СмыслоКод (MIT) |
| [`grill-me/`](./grill-me/SKILL.md) | «Прожарить» сырую идею или план вопросами до полной ясности | Matt Pocock (MIT) |
| [`plan-audit/`](./plan-audit/SKILL.md) | Проверить и усилить готовый план в `plans/` до кода (2 прохода критики + бэкап) | СмыслоКод (MIT) |
| [`domain-modeling/`](./domain-modeling/SKILL.md) | Собрать словарь терминов `CONTEXT.md` и архитектурные решения `docs/decisions/` | Matt Pocock (MIT) |
| [`codebase-design/`](./codebase-design/SKILL.md) | Спроектировать глубокие модули и чистые границы до написания кода | Matt Pocock (MIT) |

## 2. Реализация, отладка и надёжность

| Скилл | Когда вызывать | Источник / лицензия |
|---|---|---|
| [`bulletproof/`](./bulletproof/SKILL.md) | Нетривиальная фича с нуля: стадийная разработка S/M/L от спеки до ревью | Artemiy Miller (MIT) |
| [`plan-execute/`](./plan-execute/SKILL.md) | Исполнить уже одобренный план по фазам с двойной проверкой каждой фазы | СмыслоКод (MIT) |
| [`tdd/`](./tdd/SKILL.md) | Написать бизнес-логику или фикс от красного теста (Red-Green-Refactor) | Matt Pocock (MIT) |
| [`diagnose/`](./diagnose/SKILL.md) | Систематический поиск причины сложного бага без угадывания | СмыслоКод (MIT) |
| [`observability/`](./observability/SKILL.md) | Добавить логи, метрики и алерты в сервис, бота, очередь или вебхук | Addy Osmani (MIT) |
| [`premerge-check/`](./premerge-check/SKILL.md) | Обязательные 4 проверки + механический сторож `floor-guard.mjs` перед push/merge/deploy | СмыслоКод + Addy Osmani (MIT) |

## 3. Интерфейс, объяснения и улучшение среды

| Скилл | Когда вызывать | Источник / лицензия |
|---|---|---|
| [`unslop/`](./unslop/SKILL.md) | Довести экран до чистого дизайна и убрать признаки «нейросетевого» UI | Damir Sokolovsky (CC-BY-4.0) |
| [`eli5/`](./eli5/SKILL.md) | Объяснить сложную тему новичку или клиенту одной HTML-страницей со схемами | Thariq Shihipar / рус. адаптация (MIT) |
| [`retro/`](./retro/SKILL.md) | Провести ретроспективу сессии и перевести уроки в правила `ai-clone/feedback/` | Matt Pocock (MIT) |
| [`writing-for-agents/`](./writing-for-agents/SKILL.md) | Написать или улучшить `CLAUDE.md`, `AGENTS.md`, правило или свой скилл | Matt Pocock (MIT) |

## Как добавить свой скилл

1. Создай папку `.claude/skills/<имя-латиницей>/`.
2. Положи внутрь `SKILL.md` с frontmatter (`name`, `description` - одно чёткое предложение, когда применять) и разделами «Когда применять» → «Шаги» → «Что вернуть».
3. Проверь текст по правилам `.claude/skills/writing-for-agents/SKILL.md`.
4. Один скилл = одна узкая задача.
