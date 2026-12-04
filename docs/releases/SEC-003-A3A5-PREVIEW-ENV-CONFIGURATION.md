# SEC-003 + A3/A5 — Preview Environment Configuration

Дата проверки: `2026-11-25`
Контрольный момент: `2026-11-25T16:05:13Z`
Статус: **настройка остановлена до deployment**

## 1. Итог

Точный Test target, Deployment Protection, состояние Supabase и runtime-контракт
повторно подтверждены. Разрешённая запись branch-scoped переменных была
предпринята только для целевой ветки, но Vercel отклонил её до создания entry:

```text
400 BAD_REQUEST: Branch "codex/sec-003-a3a5-integration" not found in the connected Git repository.
```

После отказа повторная выборка Vercel показывает `0` переменных с
`gitBranch=codex/sec-003-a3a5-integration`. Частичной конфигурации нет.
Read-only `git ls-remote --heads origin
refs/heads/codex/sec-003-a3a5-integration` завершился успешно с пустым
результатом: remote ref действительно отсутствует.

Создание remote branch или `push` в этом этапе запрещены. Дополнительно текущий
`vercel.json` не содержит `git.deploymentEnabled` для подавления автоматического
Git deployment. Поэтому создавать remote ref без отдельного согласования нельзя:
это может инициировать запрещённый Preview deployment до готовности Runtime
Isolation и Key Attestation.

**BLOCKED — PREVIEW ENV CONFIGURATION**

## 2. Подтверждённый target

| Поле | Подтверждённое значение |
| --- | --- |
| Repository | `Shvachkomax/Tochka-Opori` |
| Worktree | `/Users/macintosh/Documents/ChatGPT/Точка опоры-sec-003-a3a5-integration` |
| Branch | `codex/sec-003-a3a5-integration` |
| HEAD | `a2e67431d7c0f31ca45e9e172fc95ac3e4ae6cea` |
| Vercel team ID | `team_jz62HvP7dHkV2B8RVFGPzRom` |
| Vercel team slug | `maxim-shvachko-s-projects` |
| Vercel project | `tochka-opori-test` |
| Vercel project ID | `prj_BSzyfSJjjrCTI0RieWuVxR8qh3el` |
| Vercel target | `Preview` |
| Project marker | `live=false`, Node `24.x` |
| Supabase Test | `eehyehlhiyztciaezaus` / `Tochka-Opori-Preview-Test` |
| Supabase status | `ACTIVE_HEALTHY`, `eu-west-1`, PostgreSQL `17.6.1.155` |

Vercel не содержит deployment, одновременно совпадающего с целевыми branch и
SHA: результат `0`. Ни один deployment в этом этапе не создавался.

## 3. Deployment Protection

Состояние проекта после неуспешной env-операции:

| Механизм | Состояние |
| --- | --- |
| Vercel Authentication / SSO | enabled |
| Scope | `all_except_custom_domains` |
| Password Protection | disabled |
| Trusted IPs | disabled |
| Изменения этого этапа | отсутствуют |

Для будущего E2E разрешён только сгенерированный `.vercel.app` URL этого Test
project. Custom domains нельзя назначать: они исключены из текущего SSO scope.
Deployment Protection не отключалась и не обходилась.

## 4. Разрешённая конфигурация и фактический результат

До записи было подтверждено, что целевая ветка имеет `0` branch-scoped entries.
Ниже перечислен точный набор, который планировалось добавить как Preview-only
override. Значения пяти flags взяты из существующего runtime-контракта и
предыдущего preflight; значения не изобретались.

| Variable | Планируемое значение | Type | Target | Git branch | Результат |
| --- | --- | --- | --- | --- | --- |
| `DEPLOYMENT_PURPOSE` | `test` | Config/plain | Preview | `codex/sec-003-a3a5-integration` | не создана |
| `EXPECTED_VERCEL_GIT_COMMIT_REF` | `codex/sec-003-a3a5-integration` | Config/plain | Preview | та же | не создана |
| `MY_PRACTICE_REQUIRE_TEST_DB` | `true` | Config/plain | Preview | та же | не создана |
| `MY_PRACTICE_SERVER_ENABLED` | `true` | Config/plain | Preview | та же | не создана |
| `MY_PRACTICE_ALLOWED_SUPABASE_REF` | `eehyehlhiyztciaezaus` | Config/plain | Preview | та же | не создана |
| `VITE_ENABLE_MY_PRACTICE_PILOT` | `true` | Config/plain | Preview | та же | не создана |
| `VITE_ENABLE_MY_PRACTICE_SERVER_UI` | `true` | Config/plain | Preview | та же | не создана |

Первая batch-операция не создала entries. Одиночная контрольная попытка для
`DEPLOYMENT_PURPOSE` вернула приведённый выше `400 BAD_REQUEST`. После этого
повторные попытки остановлены: ошибка относится не к значению, а к отсутствию
ветки в подключённом Git repository.

### Не предпринятые записи

| Variable | Причина остановки |
| --- | --- |
| `EXPECTED_SUPABASE_SERVICE_ROLE_KEY_SHA256` | нет доказанного fingerprint именно для наследуемого current Preview server key; branch отсутствует |
| `SITE_URL` | адрес exact protected branch Preview ещё не существует; branch отсутствует |
| `MY_PRACTICE_FINANCIAL_MODE` | должен оставаться unset; создавать запрещено |

## 5. Эффективная конфигурация после попытки

Read-only metadata Vercel подтверждает:

- `SUPABASE_URL` существует в общем Preview scope;
- `SUPABASE_SERVICE_ROLE_KEY` существует в общем Preview scope как Sensitive;
- `CONTINUATION_SECRET_PEPPER` существует в общем Preview scope как Sensitive;
- `CLIENT_API_SIGNING_SECRET` существует в общем Preview scope как Sensitive;
- `EXPECTED_SUPABASE_PROJECT=eehyehlhiyztciaezaus` существует в общем Preview
  scope;
- `EXPECTED_SUPABASE_SERVICE_ROLE_KEY_SHA256` существует только у другой ветки
  `codex/sec-003-legacy-bypass`, а не в общем Preview scope и не у текущей ветки;
- все семь entries из раздела 4 по-прежнему отсутствуют у текущей ветки;
- `MY_PRACTICE_FINANCIAL_MODE` отсутствует среди всех `101` видимых project env
  entries, то есть не наследуется текущей веткой;
- общий Preview `SITE_URL` остаётся адресом другого контура
  `https://tochka-opori-health-live-test.vercel.app` и не годится для A3 invite
  URLs текущего target.

Значения Sensitive variables не извлекались, не выводились и не изменялись.
Операции с `SUPABASE_SERVICE_ROLE_KEY`, `CONTINUATION_SECRET_PEPPER` и
`CLIENT_API_SIGNING_SECRET` не выполнялись.

Так как API отверг branch-scoped create до записи и текущая ветка остаётся с
нулевым количеством entries:

- общие Preview variables не изменены;
- Production variables не изменены;
- переменные других веток не изменены;
- ротации или копирования секретов не было.

## 6. Runtime Isolation и My Practice

Runtime policy требует одновременно:

1. системные `VERCEL=1`, `VERCEL_ENV=preview`, exact Test project ID и фактический
   `VERCEL_GIT_COMMIT_REF`;
2. `EXPECTED_VERCEL_GIT_COMMIT_REF`, равный фактической ветке;
3. `DEPLOYMENT_PURPOSE=test`;
4. `EXPECTED_SUPABASE_PROJECT=eehyehlhiyztciaezaus`;
5. exact Test Supabase URL и independently supplied key fingerprint.

Пять My Practice flags не обходят этот policy. Серверный gate дополнительно
сверяет exact allowlisted Test ref и HTTPS hostname. UI flags только показывают
test UI; они не предоставляют серверный доступ.

Локальные non-network проверки текущего HEAD прошли:

```text
Universal runtime isolation: PASS (51 checks; all blocked scenarios created 0 Supabase clients; no network)
Practice financial modes: PASS (test credits opt-in, disabled Production default, real payments blocked)
My Practice DB gate: PASS (no inherited Production DB access)
```

Это проверка source-controlled контрактов, не cloud runtime PASS. Пока branch
entries отсутствуют, будущий DB-backed runtime должен закрыться fail-closed.

## 7. Key Attestation

### 7.1 Текущее состояние

В общем Preview scope есть server key, но expected SHA-256 для текущей ветки и
общего Preview scope отсутствует. Fingerprint другой ветки нельзя переносить:
та ветка имеет собственный branch-scoped `SUPABASE_SERVICE_ROLE_KEY`, и metadata
Vercel не доказывает, что его bytes совпадают с наследуемым current Preview key.

Предыдущий runtime PASS другой ветки доказывает корректность только её пары
`key + expected fingerprint`. Он не является attestation текущего effective key.

### 7.2 Безопасное действие владельца

После создания remote branch, но до deployment:

1. Открыть Supabase Dashboard только для проекта
   `eehyehlhiyztciaezaus` (`Tochka-Opori-Preview-Test`) и получить существующий
   server/service-role key из **Settings → API Keys**. Не вставлять его в чат,
   issue, файл, shell argument или отчёт.
2. По собственному secret inventory/provenance подтвердить, что это именно тот
   key, который уже хранится в общем Vercel Preview
   `SUPABASE_SERVICE_ROLE_KEY`. Vercel Sensitive value не извлекать. Если
   provenance установить нельзя — остановиться; существующий key не заменять и
   не ротировать в рамках этого этапа.
3. Скопировать подтверждённый key в macOS clipboard и из exact integration
   worktree выполнить:

   ```bash
   npm run verify:preview-key -- --clipboard
   ```

   Скрипт читает key из clipboard, немедленно очищает clipboard, проверяет
   формат/project role, выполняет `GET` только к source-controlled Test endpoint
   `https://eehyehlhiyztciaezaus.supabase.co/rest/v1/`, не читает response body и
   при HTTP `200` вычисляет SHA-256. В clipboard возвращается только fingerprint.
4. Требуемый результат: `VERIFIED_TEST_PROJECT` и `PASS`. Любой иной статус —
   stop; не вычислять и не использовать fingerprint непроверенного key.
5. Добавить полученные `64 lowercase hex` как branch-scoped Preview Sensitive
   entry `EXPECTED_SUPABASE_SERVICE_ROLE_KEY_SHA256` для exact branch. Сам key
   при этом не менять.
6. На опубликованном Preview отдельно проверить runtime gate. Только runtime
   comparison фактического Vercel key с independently supplied fingerprint может
   дать Key Attestation PASS.

Fingerprint не является заменой server key и не должен вычисляться из случайно
найденного runtime value ради прохождения gate.

## 8. Financial Isolation

`MY_PRACTICE_FINANCIAL_MODE` остаётся unset во всех наследуемых scopes.
В Test-контексте это даёт:

```text
mode = null
code = FINANCIAL_MODE_REQUIRED
financialActionsAllowed = false
```

В текущем коде `reservePracticeBooking` при `mode=null` останавливается до RPC,
а `payPracticeBookingCredits` и `confirmPracticeTestPayment` разрешены только в
явном `test_credits`. Поэтому booking/payment mutations остаются fail-closed.

Не активированы:

- `payments_disabled` — этот mode допускает отдельный путь запроса записи без
  оплаты, который в данной задаче остаётся отложенным;
- `test_credits`;
- `real_payments` или внешний payment provider.

Supabase ledger проверен read-only: `50` local migrations, `50` remote
migrations, `pending=0`, `remote-only=0`. Последняя remote migration —
`20261123223548 / sec_003_health_bootstrap`. Schema и ledger не изменялись.

## 9. SITE_URL: безопасный двухэтапный план

Точное значение `SITE_URL` нельзя подтвердить до первого exact Preview: у
целевых branch/SHA сейчас нет deployment и защищённого branch URL. Использовать
текущий inherited URL другого контура или придумывать hostname запрещено.

После устранения branch/env blockers и отдельного разрешения на deployment:

1. Опубликовать первый protected cloud Preview exact HEAD без изменения общего
   `SITE_URL`. Не выполнять A3 invitation flow на этом deployment.
2. Read-only metadata подтвердить project/team, Preview target, exact
   branch/SHA, `.vercel.app` host и SSO response до приложения.
3. Получить Vercel-generated stable branch URL этого же project. Если Vercel
   показывает только immutable deployment URL и не даёт подтверждённого branch
   URL, остановиться и согласовать exact same-project protected origin; custom
   domain и guessed hostname не использовать.
4. Добавить подтверждённый `https://<protected-branch-host>.vercel.app` как
   branch-scoped Preview Config `SITE_URL` только для целевой ветки.
5. Опубликовать второй Preview из того же exact HEAD и повторно проверить
   provenance/protection. Только второй deployment допускается к A3 invite E2E.

Общий Preview `SITE_URL` при этом не меняется.

## 10. Конкретный blocker remote branch

Vercel допускает branch-specific Preview env только для ветки, существующей в
подключённом Git repository. Официальный механизм подавления auto-deploy —
`git.deploymentEnabled` в `vercel.json`, в том числе по имени ветки:
<https://vercel.com/docs/project-configuration/git-configuration>.

Текущий exact HEAD содержит только `rewrites` и `functions`; секции `git` нет.
Следовательно, безопасная разблокировка требует отдельного решения владельца,
которое выходит за разрешения этого этапа:

1. отдельно разрешить создание remote branch/ref на exact SHA;
2. **до создания ref** обеспечить подтверждённое подавление Git auto-deploy для
   этой ветки либо другим согласованным способом гарантировать, что Git event не
   создаст deployment;
3. создать remote branch строго на
   `a2e67431d7c0f31ca45e9e172fc95ac3e4ae6cea`, без merge;
4. подтвердить, что deployment не создан и HEAD не изменён;
5. повторить добавление семи branch-scoped Config entries из раздела 4;
6. выполнить independent key attestation и добавить fingerprint;
7. только после отдельного разрешения перейти к двухэтапному Preview из раздела
   9.

Изменение `vercel.json`, новый commit, push, изменение project Git settings или
создание deployment в текущей задаче не разрешены и не выполнялись. Нельзя
просто push-нуть ветку и считать возможный автоматический Preview допустимым.

## 11. Точечный rollback

Текущий rollback: **не требуется**. Vercel не создал ни одной variable, поэтому
нет env IDs для удаления и нет частичного состояния.

Для будущей разрешённой настройки rollback должен быть таким:

1. при создании каждого entry записать его Vercel env ID без value;
2. при откате удалить только эти IDs в project
   `prj_BSzyfSJjjrCTI0RieWuVxR8qh3el` и team
   `team_jz62HvP7dHkV2B8RVFGPzRom`;
3. перед удалением сверить `target=[preview]` и
   `gitBranch=codex/sec-003-a3a5-integration`;
4. не удалять одноимённые common Preview, Production или entries других веток;
5. после удаления получить exact branch filter и подтвердить ожидаемый список;
6. `SUPABASE_SERVICE_ROLE_KEY`, pepper и signing secret rollback не затрагивает.

## 12. Точный план будущего protected cloud Preview

План не выполнялся и требует отдельного разрешения после полной env-настройки.

### 12.1 Exact source

1. Создать уникальный каталог через `mktemp -d` в `/private/tmp`.
2. Клонировать из integration worktree только committed branch с
   `--no-hardlinks --single-branch --branch codex/sec-003-a3a5-integration`.
3. В temp clone установить `origin` только на
   `https://github.com/Shvachkomax/Tochka-Opori.git`; push не выполнять.
4. Проверить:
   - HEAD ровно `a2e67431d7c0f31ca45e9e172fc95ac3e4ae6cea`;
   - branch ровно `codex/sec-003-a3a5-integration`;
   - `git status --porcelain` пуст;
   - в upload нет `.env*` кроме tracked `.env.example` без values, `.vercel`,
     реальных данных, exports и untracked release reports.

### 12.2 Dry run

```bash
vercel deploy --dry --json \
  --project prj_BSzyfSJjjrCTI0RieWuVxR8qh3el \
  --scope maxim-shvachko-s-projects \
  --target preview
```

Проверить manifest и отсутствие secret/data files. `--dry` не должен создавать
deployment.

### 12.3 Cloud deployment

Только после отдельного разрешения:

```bash
vercel deploy --json --yes --archive=tgz \
  --project prj_BSzyfSJjjrCTI0RieWuVxR8qh3el \
  --scope maxim-shvachko-s-projects \
  --target preview
```

Запрещены `--prod`, `--prebuilt`, `--force`, `promote`, ручной `alias`, custom
domain и env flags. Это cloud build; Sensitive variables остаются на Vercel.
Explicit project/scope исключают white-label targets, а `--target preview`
исключает Production. См. <https://vercel.com/docs/cli/deploy>.

### 12.4 Post-deploy stop gates

До app/API E2E read-only inspect должен подтвердить:

- exact project/team;
- Preview target;
- exact branch и SHA;
- deployment state `READY`;
- generated `.vercel.app` URL;
- отсутствие Production/custom domains и promotion;
- SSO Protection до приложения;
- Runtime Isolation и Key Attestation реальным DB-backed request без вывода env;
- Test DB marker только в `eehyehlhiyztciaezaus`.

Любое несовпадение означает stop. Metadata или работающая страница не являются
runtime PASS.

## 13. Ограничение платных внешних вызовов

В этом этапе внешние AI, voice и payment calls не выполнялись. Для будущего E2E:

- не включать live/voice/AI flags и не добавлять платный provider key;
- Health daily-log проверять с `run_ai:false`;
- Health bootstrap считать только DB/fallback проверкой, а не AI-success PASS;
- не вызывать `analyze`, `transcribe`, live socket или payment provider для
  платного happy path без отдельного budget/owner approval;
- использовать только синтетические данные и exact cleanup manifest.

Наличие inherited test credential само по себе не разрешает платный вызов.
Runtime spend controls должны быть повторно проверены уже на точном Preview.

## 14. Контроль неизменности

| Контроль | Результат |
| --- | --- |
| Target branch env после попытки | `0` |
| Exact branch/SHA deployments | `0` |
| Common Preview env | не изменены |
| Production env | не изменены |
| Sensitive secrets | не извлекались и не изменялись |
| Deployment Protection | сохранена |
| Supabase schema / ledger | без writes; `50/50`, pending `0` |
| Git HEAD | `a2e67431d7c0f31ca45e9e172fc95ac3e4ae6cea` |
| Commit / push / merge | не выполнялись |
| Deployment | не выполнялся |
| Основная рабочая копия | не изменялась |
| `qwen-r234b-preaudit.md` | не изменялся |

Перед созданием этого отчёта в integration worktree были только четыре
ожидаемых untracked release reports из предыдущих этапов; tracked и staged
changes отсутствовали. Этот файл добавлен как отдельный untracked report.

## 15. Остаточные риски и блокеры

1. Target branch не существует для Vercel Git integration, поэтому branch env
   невозможно создать; это независимо подтверждено пустым `git ls-remote`.
2. Простое создание/push branch может автоматически создать запрещённый Preview;
   в current HEAD нет `git.deploymentEnabled=false` для этой ветки.
3. Семь обязательных branch entries не созданы; Runtime Isolation и My Practice
   cloud runtime гарантированно не готовы.
4. Fingerprint current effective server key не подтверждён.
5. `SITE_URL` другого контура наследуется до двухэтапной настройки.
6. Runtime gates ещё не проверены на Node 24 cloud runtime.
7. E2E, платные вызовы и cleanup не выполнялись на этом этапе.

## 16. Финальный вердикт

**BLOCKED — PREVIEW ENV CONFIGURATION**

Конфигурация остановлена без частичных Vercel изменений. Для продолжения
владельцу нужно отдельно согласовать безопасное создание remote branch exact SHA
без auto-deploy. После появления ветки можно точечно создать разрешённые
branch-scoped entries, независимо аттестовать current Test server key и только
затем запросить отдельное разрешение на protected Preview deployment.
