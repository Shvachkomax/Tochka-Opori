# SEC-003 + A3/A5 — Protected Preview Preflight

- Дата: 2026-11-25 18:44 MSK
- Режим: **READ-ONLY PREFLIGHT / NO DEPLOYMENT**
- Worktree: `/Users/macintosh/Documents/ChatGPT/Точка опоры-sec-003-a3a5-integration`
- Ветка: `codex/sec-003-a3a5-integration`
- HEAD: `a2e67431d7c0f31ca45e9e172fc95ac3e4ae6cea`
- Разрешённый Supabase ref: `eehyehlhiyztciaezaus`
- Production ref `blwogrdezfhprdpdnxtn`: **не использовался**
- Итог: **BLOCKED — PREVIEW PREFLIGHT**

## 1. Краткий итог

Защищённый Vercel Preview является правильным способом завершить runtime E2E:
облачная сборка и Functions могут использовать существующие Vercel Secrets без
их извлечения в локальный runtime. Точный Test target подтверждён и находится в
source-controlled allowlist проекта.

Публиковать текущую ветку пока нельзя. Для
`codex/sec-003-a3a5-integration` отсутствуют три обязательных runtime binding:

- `DEPLOYMENT_PURPOSE=test`;
- `EXPECTED_VERCEL_GIT_COMMIT_REF=codex/sec-003-a3a5-integration`;
- `EXPECTED_SUPABASE_SERVICE_ROLE_KEY_SHA256=<attested SHA-256 Test key>`.

Без них универсальный `getSupabase()` gate завершится
`RUNTIME_ISOLATION_BLOCKED` до создания клиента. Это безопасный fail-closed, но
не рабочий E2E runtime.

Для запрошенной проверки «Моя практика» также отсутствует branch-specific
Test override. Минимальный безопасный набор приведён в разделе 6. Финансовый
режим должен остаться unset: это даёт `FINANCIAL_MODE_REQUIRED` и запрещает
оплату/подтверждение записи.

В этом этапе не выполнялись deployment, Vercel env mutation, Supabase write,
schema/ledger change, commit, push, merge или ротация секретов.

## 2. Границы доказательства

Проверены read-only:

- Git branch/HEAD/status в отдельном integration worktree;
- Vercel team, project, protection, domains, deployments и metadata env;
- наличие Secret/Config и их scope, но не значения Secret;
- source-controlled Runtime Isolation, Key Attestation, My Practice и financial
  gates;
- Supabase project health и migration ledger.

Значения `SUPABASE_SERVICE_ROLE_KEY`, `CONTINUATION_SECRET_PEPPER`,
`CLIENT_API_SIGNING_SECRET` и других Secrets не извлекались и не печатались.
Vercel Secret является write-only после сохранения; текущий value скрыт и при
редактировании должен быть задан заново. См.
<https://vercel.com/docs/environment-variables/sensitive-environment-variables>.

Работающий старый Preview не принимался за доказательство текущего HEAD.
Deployment текущей ветки и SHA в проекте отсутствует.

## 3. Подтверждённый Vercel target

| Поле | Подтверждённое значение |
| --- | --- |
| Team name | `Maxim Shvachko's projects` |
| Team slug | `maxim-shvachko-s-projects` |
| Team ID | `team_jz62HvP7dHkV2B8RVFGPzRom` |
| Project | `tochka-opori-test` |
| Project ID | `prj_BSzyfSJjjrCTI0RieWuVxR8qh3el` |
| Project account ID | `team_jz62HvP7dHkV2B8RVFGPzRom` |
| Source repository | `Shvachkomax/Tochka-Opori` |
| Source-controlled profile | `test` |
| Supabase Test | `eehyehlhiyztciaezaus` / `Tochka-Opori-Preview-Test` |
| Vercel Node runtime | `24.x` |
| Project `live` metadata | `false` |

`lib/security/deployment-identities.js` связывает именно
`prj_BSzyfSJjjrCTI0RieWuVxR8qh3el` с `tochka-opori-test` в Test allowlist.
Production Vercel project имеет другой ID, а Runtime Isolation связывает Test
profile только с `eehyehlhiyztciaezaus` и точным origin
`https://eehyehlhiyztciaezaus.supabase.co`.

Последний существующий deployment проекта:

- deployment ID `dpl_4V6iuoCv9QB4wuziAXVLGk4APwgi`;
- Preview (`target=null`), `READY`;
- ветка `codex/sec-003-legacy-bypass`;
- SHA `7e62625a0344b5f42a533923d2669e827399367c`.

Он не относится к целевой ветке и не будет использоваться для E2E. Фильтр по
целевой ветке и SHA `a2e67431...` вернул 0 deployments.

## 4. Deployment Protection и домены

Read-only project metadata:

| Контроль | Состояние | Вывод |
| --- | --- | --- |
| Vercel Authentication / SSO | enabled | Generated Preview URL закрыт для публичного доступа |
| Protection scope | `all_except_custom_domains` | Использовать только generated Preview URL; custom/project aliases запрещены для теста |
| Password Protection | disabled | Не требуется при включённом SSO |
| Trusted IPs | disabled | Не используется |
| Project domains | `tochka-opori-test.vercel.app`, `tochka-opori-test-maxim-shvachko-s-projects.vercel.app` | Не назначать и не использовать как E2E target |

Vercel Standard Protection защищает deployments за исключением production
domains, а Vercel Authentication допускает только пользователей с подходящим
доступом. Поэтому тестовый target — исключительно commit-specific generated
URL, возвращённый новой Preview публикацией. См.
<https://vercel.com/docs/deployment-protection>.

Для автоматизированного доступа не нужно отключать protection или создавать
публичный diagnostic endpoint. Предпочтительный путь — короткоживущий OIDC
self-access: development этого же проекта по умолчанию может обращаться к его
Preview и передавать токен в `x-vercel-trusted-oidc-idp-token`. Перед E2E нужно
read-only подтвердить, что default self-access не был удалён кастомным правилом.
См. <https://vercel.com/docs/deployment-protection/methods-to-bypass-deployment-protection/trusted-sources>.

Не использовать shareable links и не создавать постоянный Protection Bypass
for Automation. `vercel curl` допустим только если заранее подтверждено, что он
не создаст новый persistent bypass; основной план использует short-lived OIDC.

## 5. Cloud environment для целевой ветки

Vercel применяет к Preview общие Preview variables, а branch-specific entry с
тем же key имеет приоритет. Для целевой ветки отдельных overrides сейчас нет.
См. <https://vercel.com/docs/environment-variables>.

### 5.1 Обязательный runtime set

| Переменная | Effective state для `codex/sec-003-a3a5-integration` | Оценка |
| --- | --- | --- |
| `SUPABASE_URL` | присутствует как общий Preview Secret; значение non-readable | AVAILABLE, но provenance требует attestation |
| `SUPABASE_SERVICE_ROLE_KEY` | присутствует как общий Preview Secret; значение non-readable | AVAILABLE, но provenance требует attestation |
| `EXPECTED_SUPABASE_PROJECT` | общий Preview Config = `eehyehlhiyztciaezaus` | PASS |
| `EXPECTED_SUPABASE_SERVICE_ROLE_KEY_SHA256` | отсутствует; entry есть только у другой ветки | **BLOCKER** |
| `CONTINUATION_SECRET_PEPPER` | общий Preview Secret | AVAILABLE |
| `CLIENT_API_SIGNING_SECRET` | общий Preview Secret | AVAILABLE |
| `DEPLOYMENT_PURPOSE` | для current branch отсутствует | **BLOCKER** |
| `EXPECTED_VERCEL_GIT_COMMIT_REF` | отсутствует | **BLOCKER** |
| Vercel system vars | должны дать `VERCEL=1`, `VERCEL_ENV=preview`, exact project ID и Git ref | owner/dry-run check required |

Наличие Secret означает доступность для следующей облачной Preview
build/runtime, но не подтверждает его value. Положительный DB handler может
считаться доказательством только после прохождения всех source-controlled
checks и фактического запроса к exact Test Supabase.

### 5.2 Остальные runtime controls

| Переменная/группа | Состояние | Влияние |
| --- | --- | --- |
| `HEALTH_LIVE_ENABLED`, `SUPPORT_LIVE_ENABLED` | `false` | live connections закрыты |
| `VITE_HEALTH_LIVE_ENABLED`, `VITE_SUPPORT_LIVE_ENABLED` | `false` | live UI скрыт |
| `HEALTH_VOICE_ENABLED`, `VITE_HEALTH_VOICE_ENABLED` | `false` | voice закрыт |
| `LIVE_BUDGET_RELAY_ENABLED` | `false` | live provider fail-closed |
| `OPENAI_API_KEY` | отсутствует | обычный AI provider не имеет платного credential |
| `OPENAI_API_KEY_test` | общий Preview Secret | используется только `api/live-socket.js` для allowlisted Test project; live gates выше закрыты |
| AI telemetry / Langfuse | effective general Preview entries отсутствуют | telemetry не включается |
| `VITE_APP_BRAND` | `default` | `DEPLOYMENT_ORGANIZATION_ID` не требуется |
| `ANMED_SUPPORT_ONLY` / `SUPPORT_ONLY` | `false` / absent | оба модуля доступны |
| `SITE_URL` | общий Preview Config указывает на `tochka-opori-health-live-test.vercel.app` | **не подходит для A3 invite URL текущего target** |

`SITE_URL` не меняет фактический deployment target и exact Preview origin всё
равно добавляется в CORS через system `VERCEL_URL`. Однако `getInviteUrl()`
предпочитает `SITE_URL`, поэтому с текущим effective value приглашение уводит
на другой host. Для полного A3 E2E владелец должен создать branch-specific
`SITE_URL` с защищённым branch-generated URL этого же Test project после его
появления и затем повторно опубликовать тот же HEAD. До этого invitation-link
flow не запускать. Не использовать production/custom project domain.

### 5.3 Действия владельца до публикации

Минимально необходимые branch-scoped Preview Config entries:

```text
DEPLOYMENT_PURPOSE=test
EXPECTED_VERCEL_GIT_COMMIT_REF=codex/sec-003-a3a5-integration
EXPECTED_SUPABASE_SERVICE_ROLE_KEY_SHA256=<64 lowercase hex of exact Test key>
```

Scope для всех трёх: **Preview / branch
`codex/sec-003-a3a5-integration` only**. Fingerprint должен быть вычислен
владельцем из существующего server key проекта `eehyehlhiyztciaezaus` вне
чата и независимо от Vercel Secret. Сам key и hash не выводить в logs.
Все три entries могут быть Vercel Config: это policy bindings, а не
credentials. `SUPABASE_SERVICE_ROLE_KEY`, pepper и signing secret остаются
типом Secret.

Также подтвердить в project settings, что system environment variables
экспонируются deployment runtime. Vercel описывает `VERCEL_URL`,
`VERCEL_ENV`, `VERCEL_PROJECT_ID` и Git metadata как system variables:
<https://vercel.com/docs/environment-variables/system-environment-variables>.

Если владелец не может доказать provenance общего Preview
`SUPABASE_SERVICE_ROLE_KEY`, безопасный вариант — заново внести **тот же
существующий Test key** как branch-specific Secret вместе с exact Test
`SUPABASE_URL` и matching fingerprint. Это конфигурационное переопределение, а
не ротация. Production key запрещён. Если исходный Test key недоступен —
остановиться; ротация не входит в этот этап.

`CONTINUATION_SECRET_PEPPER` и `CLIENT_API_SIGNING_SECRET` не изменять: они
доступны из общего Test Preview scope. Если runtime validation покажет их
непригодность, остановиться, не генерировать замену автоматически.

## 6. My Practice override

### 6.1 Причина отсутствия

Feature задуман как explicit branch-only Test pilot. Без точных server/UI flags
код намеренно оставляет API и UI закрытыми. Для current branch нет ни одного
My Practice override; общие Preview flags не используются, чтобы случайно не
активировать pilot в других проектах или ветках.

### 6.2 Минимальная безопасная конфигурация владельца

Все entries ниже — Vercel Config с областью **Preview / branch
`codex/sec-003-a3a5-integration` only**.

| Переменная | Допустимое значение | Назначение |
| --- | --- | --- |
| `MY_PRACTICE_REQUIRE_TEST_DB` | `true` | дополнительный fail-closed gate: любой `getSupabase()` закрыт, если Test server gate не собран полностью |
| `MY_PRACTICE_SERVER_ENABLED` | `true` | explicit opt-in серверных My Practice handlers |
| `MY_PRACTICE_ALLOWED_SUPABASE_REF` | `eehyehlhiyztciaezaus` | exact allowlist Test DB |
| `VITE_ENABLE_MY_PRACTICE_PILOT` | `true` | включает разделы «Обзор/Календарь/Услуги/Места/Финансы» только в Preview/test build |
| `VITE_ENABLE_MY_PRACTICE_SERVER_UI` | `true` | включает server-backed patient/medical-record UI A5 только в Preview/test build |

Функциональный opt-in составляют четыре последних feature entries;
`MY_PRACTICE_REQUIRE_TEST_DB=true` добавляется как обязательный для этого
preflight safety belt. Он не расширяет доступ, а закрывает весь DB runtime при
неполной или ошибочной Test binding.

### 6.3 Влияние на isolation

Runtime Isolation не ослабляется:

1. universal gate сначала проверяет allowlisted Vercel project, Preview target,
   exact Git ref, `DEPLOYMENT_PURPOSE=test`, exact Test URL/ref, credential type,
   independently attested SHA-256 и continuation pepper;
2. My Practice затем отдельно требует `MY_PRACTICE_SERVER_ENABLED=true`,
   Preview/test, allowlisted Test Vercel project, exact allowed Supabase ref и
   совпадающий HTTPS host;
3. specialist identity, membership, organization и module scope определяются
   сервером, а не request body.

Financial Isolation также не ослабляется. **Не задавать**
`MY_PRACTICE_FINANCIAL_MODE`. В Test-контексте unset даёт:

```text
mode=null
code=FINANCIAL_MODE_REQUIRED
financialActionsAllowed=false
```

Не включать `test_credits`, `payments_disabled` или `real_payments`. Read-only
catalog/schedule проверки допустимы; booking/payment/confirmation mutation
должна быть проверена только как ожидаемый отказ без DB side effects.

## 7. Runtime Isolation и Key Attestation

В current HEAD `assertRuntimeDatabaseIsolation()` выполняется синхронно до
создания/кэширования Supabase client. Для положительного пути должны
одновременно совпасть:

- system `VERCEL=1`, `VERCEL_ENV=preview`, exact Test project ID и exact branch;
- expected Git ref и `DEPLOYMENT_PURPOSE=test`;
- expected project ref и exact HTTPS Test origin;
- допустимый `sb_secret_...` либо legacy service-role JWT shape;
- SHA-256 фактического key и independently supplied expected fingerprint
  (`timingSafeEqual`);
- continuation pepper длиной не менее 32 bytes и отличный от DB credential.

Публичный diagnostic endpoint для env не нужен и запрещён. После публикации:

1. deployment metadata подтверждает project/ref/SHA/Preview;
2. первый минимальный DB-backed handler либо успешно проходит universal gate,
   либо возвращает fail-closed error;
3. Vercel Function logs проверяются только на error code/reason, без вывода env;
4. exact synthetic marker read-back из `eehyehlhiyztciaezaus` подтверждает, что
   запрос дошёл до разрешённой Test DB.

Успех одного старого Preview, build или публичной страницы не является Key
Attestation PASS.

## 8. Точный план защищённой публикации

План применяется только после отдельного согласования владельцем и устранения
блокеров. В этом preflight он **не выполнялся**.

### 8.1 Подготовить exact source

1. Создать уникальный `/private/tmp` каталог.
2. Локально клонировать только committed branch из integration worktree с
   `--no-hardlinks --single-branch --branch codex/sec-003-a3a5-integration`.
3. В temp clone заменить только локальный `origin` на
   `https://github.com/Shvachkomax/Tochka-Opori.git`; push не выполнять.
4. Проверить:
   - `git rev-parse HEAD` = `a2e67431d7c0f31ca45e9e172fc95ac3e4ae6cea`;
   - branch = `codex/sec-003-a3a5-integration`;
   - `git status --porcelain` пуст;
   - отсутствуют реальные `.env`/`.env.local`/runtime env files, `.vercel`,
     реальные данные, exports и untracked release reports; допустим только
     tracked `.env.example` без значений.

Так deployment получает ровно committed HEAD, а текущие untracked отчёты не
попадают в upload.

### 8.2 Dry run

Из temp clone:

```bash
vercel deploy --dry --json \
  --project prj_BSzyfSJjjrCTI0RieWuVxR8qh3el \
  --scope maxim-shvachko-s-projects \
  --target preview
```

Проверить file manifest, framework/build settings и отсутствие secret/data
files. `--dry` не создаёт deployment.

### 8.3 Будущая команда публикации

Только после отдельного разрешения:

```bash
vercel deploy --json --yes --archive=tgz \
  --project prj_BSzyfSJjjrCTI0RieWuVxR8qh3el \
  --scope maxim-shvachko-s-projects \
  --target preview
```

Не использовать `--prod`, `--prebuilt`, `--force`, `promote`, `alias`, domain
assignment или env flags. CLI выполняет cloud build и получает Preview Secrets
на стороне Vercel. Vercel отдельно предупреждает, что `--prebuilt` не получает
system env во время build; для этого проекта prebuilt запрещён. См.
<https://vercel.com/docs/cli/deploy>.

Push отсутствует, поэтому Git integration не получает нового commit event.
Explicit project ID исключает white-label проекты. Explicit `--target preview`
и отсутствие `--prod` исключают Production deployment. Никакие публичные
production domains не назначаются.

### 8.4 Post-deploy provenance gate

До первого app/API теста через read-only inspect подтвердить:

- deployment project ID = `prj_BSzyfSJjjrCTI0RieWuVxR8qh3el`;
- team ID = `team_jz62HvP7dHkV2B8RVFGPzRom`;
- target/environment = Preview;
- Git ref = `codex/sec-003-a3a5-integration`;
- SHA = `a2e67431d7c0f31ca45e9e172fc95ac3e4ae6cea`;
- state = `READY`;
- URL — commit-specific generated `.vercel.app`;
- SSO Protection отвечает до приложения без авторизации;
- aliases/custom/production domains не назначены.

Любое несовпадение — stop, deployment не тестировать и не promote.

## 9. План E2E после публикации

Каждый объект получает уникальный `run_id`, например
`SEC003-A3A5-PP-<UTC timestamp>-<random>`. Используются только синтетические
имена, тексты, контакты и UUID. До начала фиксируется cleanup manifest со всеми
созданными IDs.

### Gate 0 — protected access и provenance

- неавторизованный request получает protection response и не достигает app;
- short-lived OIDC self-access открывает только exact Preview;
- metadata project/ref/SHA/environment совпадает с разделом 8.4;
- API и browser используют commit-specific URL; приглашения после исправления
  `SITE_URL` могут использовать только protected branch URL того же project.

### Gate 1 — Runtime Isolation / Key Attestation

- минимальный DB-backed request проходит universal gate;
- Test marker читается/создаётся только в `eehyehlhiyztciaezaus`;
- Production ref, URL и project ID отсутствуют в trace;
- logs не содержат credential, pepper, signing secret или fingerprint;
- `RUNTIME_ISOLATION_BLOCKED` либо fingerprint mismatch означает немедленный
  stop, а не обход gate.

### Gate 2 — Health bootstrap

- отправить безопасную синтетическую intake-анкету без red flags и ПДн;
- проверить один session, owner, `body_client`, intake, continuation credential,
  token hash, wallet и initial ledger receipt;
- проверить receipt ownership и отсутствие collision/partial rows;
- получить `access_token` и полный continuation code только в первичном ответе.

`OPENAI_API_KEY` отсутствует. Поэтому paid/authenticated AI call невозможен,
но текущий provider может сделать отклонённую unauthenticated network attempt,
после чего handler вернёт fallback. AI-success branch и wallet promotion нельзя
выдать за PASS в режиме «без платных AI-вызовов»: для них в current HEAD нет
cloud test provider stub. Это остаточное ограничение, а не основание включать
платный key.

### Gate 3 — continuation exchange

- Support save → code exchange → restore → rotate → old code denied;
- Health bootstrap → code exchange → restore;
- invalid format, wrong secret, unknown lookup и reused/rotated secret дают
  одинаковый внешний отказ;
- rate limit проверяется с малым контролируемым числом попыток, без DoS;
- response не раскрывает `anonymous_owner_id`, hashes или lookup existence.

### Gate 4 — patient cabinets, history и diaries

- Support и Health повторно открываются после exchange;
- history/report принадлежат только текущему owner/module;
- Support diary save/read;
- Health daily log save/read/update/idempotency с `run_ai:false`;
- Patient B не читает и не изменяет Patient A;
- session ID без token не даёт доступа;
- cross-module token/owner substitution отклоняется.

### Gate 5 — A3

- синтетический пациент связывается с авторизованным синтетическим специалистом
  в правильном module/org scope;
- кабинет пациента показывает назначенного специалиста и опубликованные услуги;
- повторный вход сохраняет связь и историю;
- foreign owner, foreign specialist, cross-module и cross-org operations denied;
- revoke exact и идемпотентный; чужой revoke не меняет rows;
- generated invite URL обязан вести только на protected Preview этого проекта.

### Gate 6 — A5

- авторизованный специалист открывает карту только связанного пациента;
- сохранить синтетическую immutable encounter version через реальный handler;
- проверить complaints/anamnesis/source/time period и version history;
- direct update/delete, forged owner, revoked grant, wrong module/org denied;
- draft summary проверяется как draft с provenance/coverage, не как диагноз и не
  как назначение.

### Gate 7 — «Моя практика»

- вход по синтетическому specialist code и HttpOnly session;
- server-derived expert/membership/organization context;
- пациенты Support/Health, клиники, места, услуги, расписание и CAS conflict;
- same-origin requirement; foreign origin denied;
- Specialist B не видит workspace/пациента/карту Specialist A;
- Organization B не получает данные Organization A;
- UI flags действительно отсутствуют в других ветках/projects.

### Gate 8 — негативная security matrix

- missing/invalid/expired/foreign patient and specialist credentials;
- cookie request с чужим Origin;
- body ID substitution, arbitrary owner ID, module and organization mismatch;
- direct `anon`/`authenticated` access к protected RPC/tables;
- continuation lookup enumeration и timing-independent generic error;
- malformed payloads, duplicate requests и concurrent CAS conflict;
- проверка, что secrets отсутствуют в HTML/JS bundle, responses и logs.

### Gate 9 — Financial Isolation

- `MY_PRACTICE_FINANCIAL_MODE` unset;
- mode response = `FINANCIAL_MODE_REQUIRED`, actions disabled;
- одна контролируемая booking/payment/confirmation mutation получает
  fail-closed refusal;
- до/после: booking, payment, reservation, wallet и ledger rows не изменились;
- не выполнять успешную booking mutation;
- не включать `payments_disabled`, `test_credits` или real payment provider.

### Gate 10 — очистка

1. Cleanup выполняется в `finally`, только по точным IDs из manifest.
2. Сначала удаляются зависимые synthetic rows, затем assignments/invitations,
   diaries/intakes/credentials, sessions/owners, specialist sessions/fixtures.
3. Никаких broad predicates, `TRUNCATE`, schema reset, migration repair или
   ledger rewrite.
4. Для append-only A5 до теста должен быть согласован exact Test-only cleanup
   путь. Если policy запрещает физическое удаление, использовать заранее
   выделенный reusable synthetic fixture и документировать неизменяемую запись;
   не ослаблять append-only protection ради уборки.
5. Post-cleanup queries по каждому ID и run marker возвращают 0 ожидаемых
   временных rows; ledger остаётся 50/50, pending 0.

Наличие `READY` Preview или успешного build не является E2E PASS. Каждый gate
фиксируется отдельно с response status, server-side row counts и cleanup
result без секретов и пользовательских данных.

## 10. Supabase read-only state

| Контроль | Результат |
| --- | --- |
| Project | `eehyehlhiyztciaezaus` / `Tochka-Opori-Preview-Test` |
| Status | `ACTIVE_HEALTHY` |
| Region | `eu-west-1` |
| PostgreSQL | `17.6.1.155` |
| Migration ledger | 50 rows / 50 versions |
| Health migration | одна `20261123223548 / sec_003_health_bootstrap` |
| Pending | 0 по предыдущему completed gate; текущий ledger без изменений |
| Writes этого этапа | 0 |

Supabase status на момент preflight продолжает показывать общий incident
`API endpoint degradation observed Nov 13-16` в состоянии `Monitoring`, при
этом exact Test project отвечает `ACTIVE_HEALTHY`:
<https://status.supabase.com/>.

## 11. Остаточные риски

1. **Core env blockers.** Три обязательных current-branch bindings отсутствуют;
   DB runtime гарантированно fail-closed.
2. **Secret provenance.** Общие Preview Secrets существуют, но их values
   non-readable. До independent fingerprint attestation нельзя утверждать, что
   service key принадлежит exact Test project.
3. **System Git metadata.** CLI upload обязан сохранить exact branch/SHA; если
   `VERCEL_GIT_COMMIT_REF` отсутствует или отличается, runtime будет закрыт.
4. **My Practice disabled.** Пять safe branch overrides отсутствуют; запрошенный
   UI/API E2E невозможен.
5. **Wrong inherited `SITE_URL`.** Invitation links указывают на другой host до
   branch-specific исправления и повторного Preview того же HEAD.
6. **Protection exception for domains.** Scope `all_except_custom_domains`
   требует запрета custom/project aliases в E2E; только generated Preview URL.
7. **No paid-AI provider stub.** Health bootstrap может проверить DB/fallback,
   но не успешную AI analysis/wallet-promotion branch без платного key или
   отдельного product change.
8. **Runtime version drift.** Локальные проверки выполнялись на Node 22, cloud
   project настроен на Node 24; cloud build/runtime ещё не проверен для HEAD.
9. **Cleanup of append-only A5.** Нельзя ослаблять immutability ради удаления;
   exact reusable fixture либо заранее одобренный cleanup должен быть определён
   до создания encounter.
10. **Global Supabase monitoring incident.** Exact project healthy, но внешний
    статус требует повторной проверки перед E2E.

## 12. Необходимые действия владельца

До разрешения deployment:

1. Добавить три core branch-scoped Preview entries из раздела 5.3.
2. Independently attest existing Test service key; при невозможности —
   branch-scope тот же Test URL/key без ротации.
3. Добавить пять My Practice/A5 Test-only entries из раздела 6.2.
4. Оставить `MY_PRACTICE_FINANCIAL_MODE` unset; не менять live/voice/AI flags.
5. Подтвердить exposure Vercel system env и default development→Preview OIDC
   self-access, не ослабляя Deployment Protection.
6. Согласовать двухшаговый protected Preview для корректного branch `SITE_URL`
   либо другой безопасный способ получить same-project protected origin; не
   использовать текущий чужой host.
7. Согласовать остаточную границу Health: fallback-only без paid AI и отдельный
   cleanup path/reusable fixture для append-only A5.
8. После этого дать отдельное разрешение только на Preview deployment exact
   HEAD по плану раздела 8.

## 13. Git и изменения этапа

До отчёта integration worktree имел точный branch/HEAD, отсутствующие staged и
tracked changes и три ожидаемых untracked release reports. Этот файл — четвёртый
ожидаемый untracked report. Основная рабочая копия не изменялась.

Не выполнялись commit, push, merge, deployment, env mutation, Supabase schema
change, повтор migration, ledger mutation, secret rotation, financial-mode
change или Deployment Protection change.

## 14. Финальный вердикт

**BLOCKED — PREVIEW PREFLIGHT**

Cloud Preview выбран правильно, точный Test Vercel/Supabase target и защита
подтверждены, а план публикации и E2E определён. Но current branch ещё не имеет
обязательной Runtime Isolation/Key Attestation binding и My Practice Test
override; `SITE_URL` также не соответствует target. Публикация остановлена до
действий владельца и отдельного согласования.
