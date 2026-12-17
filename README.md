# smyslokod-starter

Стартовый шаблон для **смысло-кодинга** - методологии, при которой смысл проекта живёт в репозитории рядом с кодом. Бизнес-контекст, план, правила и готовые промпты лежат в markdown-файлах, и Claude Code или Codex читают их, прежде чем что-либо менять.

**Стек-агностично.** Шаблон не привязан к Next.js, Python, боту или mobile. Стек выбирается на старте, методология уже на месте.

**Один процесс для всех агентов.** `docs/workflow.md` - единственный источник процесса: Claude Code подгружает его через `CLAUDE.md`, а OpenAI Codex, Google Antigravity и Qwen Code читают по ссылке из `AGENTS.md`.

---

## Что внутри

| Папка / файл | Зачем |
| --- | --- |
| `docs/workflow.md` | Процесс работы: старт по фактам, план на результат, ревью с судьёй, исполнение одобренного плана, 4 пункта перед push |
| `ai-clone/` | Базовый «второй мозг» владельца: роль (`role.md`), тон, стоп-слова, рабочие принципы и папка `feedback/` для правил из ошибок |
| `mastery/` | «Личный совет директоров»: 4 стартовые области - `vibecoding/` (СмыслоКод + Зарубин), `programmer/` (12 практиков), `positioning/` (5 авторов) и `access-control/` (RBAC, Zanzibar, ABAC) |
| `business/INDEX.md` | Ядро бизнес-контекста: проект, аудитория, проблема, цель, ограничения, приватность |
| `templates/business/` | Форма ядра и 26 форм разделов в 7 блоках: компания, продукты, аудитория, цели, экономика, маркетинг, активы. Файл раздела появляется в `business/`, когда для него есть данные |
| `CONTEXT.md` | Словарь терминов предметной области: одно понятие - одно слово |
| `plans/` | План результата: границы и полномочия, лимиты, 10 причин провала, Challenge Loop, ревью и судья, фазы, checkpoint, Self-Audit |
| `retrospectives/` | Уроки после закрытия плана |
| `.claude/rules/` | 7 правил: безопасность, git, принципы кодинга, общение с пользователем, бизнес-контекст, UI, деплой |
| `.claude/agents/` | 6 ролей: researcher, architect, critic, judge, qa-tester, ux-designer |
| `.claude/skills/` | 15 скиллов: `project-bootstrap`, `grill-me`, `bulletproof`, `plan-audit`, `plan-execute`, `premerge-check` (+ `floor-guard.mjs`), `diagnose`, `tdd`, `observability`, `codebase-design`, `domain-modeling`, `unslop`, `eli5`, `retro`, `writing-for-agents` |
| `.claude/settings.json` | Разрешения: запрет на чтение `.env`, `rm -rf`, force-push; запрос на commit и push |
| `.githooks/` | pre-push (защита main от force-push) и pre-commit (блок коммита `.env` и API-ключей) |
| `docs/prompts/` | 21 готовый промпт под типовые сценарии, карта в `docs/prompts/INDEX.md` |
| `docs/architecture/`, `docs/decisions/` | Канонический документ архитектуры (4-вопросный гейт, сущности, модули, пороги роста, 8-пунктовый чек-лист) и записи решений (ADR) |
| `docs/deployment/` | Инструкции по Vercel / Railway / Amvera (152-ФЗ) + справочник по VPS, Redis, нагрузке и бэкапам (`vps-and-backups.md`) |
| `scripts/` | doctor (диагностика окружения) и install-hooks |
| `START_HERE.md` | Первый запуск |
| `CLAUDE.md` / `AGENTS.md` | Карта проекта для Claude Code и вход для Codex |
| `CHANGELOG.md` | История версий и что изменилось при обновлении |
| `LICENSE` | MIT |

---

## Кому подходит

- Основатель или соло-разработчик, которому нужно, чтобы AI-агент действовал в рамках бизнес-контекста.
- Команда, которая хочет хранить бизнес-знания в Git, а не в Notion.
- Тот, кто работает попеременно в Claude Code и Codex: процесс у обоих один.
- Тот, кто устал объяснять агенту одно и то же в каждой сессии.

**Это НЕ:**

- Готовая SaaS-платформа.
- Аналог `create-next-app`: привязки к стеку нет, только методология и обвязка.

---

## Быстрый старт

```bash
# 1. Клонировать
git clone https://github.com/Avalon-27reg/smyslokod-starter.git my-project
cd my-project

# 2. Включить git-хуки (защита main + блок секретов)
bash scripts/install-hooks.sh        # macOS / Linux / Git Bash / WSL
pwsh scripts/install-hooks.ps1       # Windows PowerShell

# 3. Открыть в VS Code
code .
```

4. В Claude Code (или Codex) напишите, с чем пришли:
   - «хочу что-то сделать, идеи пока нет»;
   - «у меня идея: ...»;
   - «есть код» или «есть документ архитектуры»;
   - «продолжаем».

Обязательной анкеты нет: агент заполняет ядро из ваших слов и спрашивает только то, что меняет ближайшее решение. Глубину бизнес-контекста (MINIMAL / LITE / FULL) он предложит по риску проекта, её можно сменить словами. Подробно - [START_HERE.md](./START_HERE.md).

---

## Как идёт работа

```mermaid
flowchart LR
    Start[С чем пришли:<br/>идея, код,<br/>архитектура]
    Core[Ядро business/INDEX.md<br/>приватность проверена]
    Plan[План результата<br/>в plans/]
    Review[Ревью<br/>и судья]
    OK{Одобрено?}
    Phase[Фаза: тест, код,<br/>проверки, ревью, судья]
    CP[Checkpoint<br/>в плане]
    Gate[4 пункта<br/>перед push]
    Done[Приёмка<br/>и ретроспектива]

    Start --> Core --> Plan --> Review --> OK
    OK -- правки --> Plan
    OK -- да --> Phase --> CP
    CP -- следующая фаза --> Phase
    CP -- все фазы --> Gate --> Done
```

1. **Старт по фактам.** Агент определяет вход - нет идеи, идея, архитектура, код или продолжение - и предлагает ближайший полезный шаг.
2. **Второй мозг по мере данных.** Сначала ядро `business/INDEX.md`. Файл раздела создаётся из формы, когда появились факты. Приватность репозитория проверяется до первой записи.
3. **Один план на результат.** План описывает весь путь до результата, проходит независимое ревью, судья решает по каждой находке. План одобряет пользователь.
4. **Исполнение без лишних остановок.** После одобрения агент проходит все фазы сам: тест до кода, проверки стека, независимое ревью, судья, checkpoint. Он останавливается на лимитах, блокерах и действиях, которым нужно отдельное «да»: push, деплой, платежи, внешние публикации.
5. **Продолжение после паузы.** «Продолжаем» - агент сверяет checkpoint плана с файлами, diff и тестами и идёт дальше.

---

## Готовые промпты (21 штука)

См. `docs/prompts/INDEX.md`. Группы:

- **Старт и настройка под себя:** bootstrap-project, setup-ai-clone, add-mastery, add-rule, import-existing-project, design-architecture, create-business-brain, grill-idea.
- **Каждый день:** start-session («продолжаем»), end-session, cleanup-project.
- **По типу задачи:** create-feature-plan, audit-and-execute-plan, run-critique (ревью с судьёй), stress-test, add-tdd-feature, debug-bug, visual-review, deploy-project, production-readiness, install-skill-safely.

---

## Безопасность

- Запрет на чтение `.env*` в `.claude/settings.json`: Claude Code не прочитает их, даже если попросить.
- Pre-commit хук блокирует коммит `.env`, `*.pem`, `*.key` и строк, похожих на API-ключи (OpenAI / Anthropic / AWS / GitHub / Google / Slack / JWT).
- Pre-push хук блокирует force-push и удаление веток `main` / `master`.
- `git push`, `git push --force`, `git reset --hard`, `git rebase`, `rm -rf` - только после явного «да» пользователя (`.claude/rules/git.md`, `.claude/rules/security.md`).
- Приватность репозитория проверяется до первой записи бизнес-данных: в публичном репозитории `business/` уходит из git.
- Перед push, merge и деплоем - вердикт по 4 пунктам: регрессия, side effects, think ahead, совместимость. Не проверено = красное.
- Одобренный план не даёт прав на деплой, платежи, внешние публикации и установку расширений: для них нужно отдельное «да».
- Скилл, MCP или пакет из непроверенного источника ставится только после чтения исходников по `docs/prompts/install-skill-safely.md`.

---

## Деплой

| Куда | Когда выбирать | Инструкция |
| --- | --- | --- |
| **Vercel** | веб-проект без RU-ПДн | `docs/deployment/vercel.md` |
| **Railway** | международный с бэком и БД | `docs/deployment/railway.md` |
| **Amvera** | российские пользователи + 152-ФЗ | `docs/deployment/amvera.md` |

Все секреты - только через Environment Variables хостинга, не в репо.

---

## Обновление с версии 1.x

В 2.0 процесс устроен иначе: нет обязательного интервью, формы `business/` переехали в `templates/business/`, план пишется на результат, а не на функцию. Что изменилось и как перенести свой проект - [CHANGELOG.md](./CHANGELOG.md), раздел «Совместимость».

---

## Лицензия

MIT - см. [LICENSE](./LICENSE). Используйте для коммерческих и некоммерческих проектов.

---

## Что дальше

1. Прочитайте [CLAUDE.md](./CLAUDE.md) - карта проекта для агента и для вас.
2. Прочитайте [docs/workflow.md](./docs/workflow.md) - как идёт работа.
3. Напишите агенту, с чем пришли, или откройте [START_HERE.md](./START_HERE.md).
