# AGENTS.md - вход для Codex, Antigravity, Qwen Code и других агентов

> Claude Code: этот файл для других агентов, всё нужное уже загружено через `CLAUDE.md`.

1. Прочитай `CLAUDE.md` - карта проекта. Строка `@docs/workflow.md` в нём - импорт для Claude Code; для тебя это ссылка на тот же файл.
2. Прочитай `docs/workflow.md` - единый процесс работы для всех агентов.
3. Правила из раздела 4 `CLAUDE.md` читай сам: `.claude/rules/security.md`, `.claude/rules/git.md` и `.claude/rules/communication.md` - в начале сессии; остальные - когда задача касается их темы.
4. Личный контекст и правила из ошибок - `ai-clone/INDEX.md` и `ai-clone/feedback/` (читай только нужный файл, `feedback/` проверяй в начале работы).
5. Совет директоров (методы практиков) - `mastery/INDEX.md` (открывай нужную область перед архитектурными, продуктовыми и инженерными решениями).
6. Скиллы `.claude/skills/<имя>/SKILL.md` (полный список в `.claude/skills/README.md`) для тебя - рабочие инструкции: если задача совпала с описанием скилла (`bulletproof`, `plan-audit`, `plan-execute`, `premerge-check`, `diagnose`, `tdd`, `grill-me`, `unslop`, `eli5` и др.) - прочитай его `SKILL.md` и веди работу по нему.
7. Роли `.claude/agents/*.md` - для независимого ревью; как обойтись без субагентов (например, отдельной сессией) - `docs/workflow.md`, раздел 5.

Порядок старшинства файлов - в начале `docs/workflow.md`.
