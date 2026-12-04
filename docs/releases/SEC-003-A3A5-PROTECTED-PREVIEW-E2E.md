# SEC-003 + A3/A5 — Protected Preview & E2E

- Дата: `2026-11-27 09:13 MSK`
- Контрольный момент: `2026-11-27T06:13:05Z`
- Режим: **PROTECTED TEST PREVIEW / STOP-ON-FIRST-RUNTIME-BLOCKER**
- Итог: **BLOCKED — A5 SUPPORT CANONICAL OWNER RESOLUTION**

## 1. Краткий итог

Key Attestation и исходный A5 `ReferenceError` устранены. Новый commit
`23d96d3…` прошёл локальную и cloud build matrix, а protected Preview — Runtime
Isolation, Key Attestation, Test DB binding и Financial Isolation. Прежний HTTP
`500` больше не воспроизводится.

Acceptance остановлен на втором интеграционном дефекте: каноническая
owner-scoped Support relationship намеренно имеет `public_code = null`, но A5
authorization всё ещё требует legacy `public_code`. Первый A5 Support write
вернул HTTP `403` до append-only RPC. Browser E2E после blocker не запускался.

Разделы 2–24 сохранены как историческая запись предыдущих этапов. Актуальные
доказательства нового commit, Preview, очистки и вердикта находятся в разделах
25–32 и отдельном отчёте `SEC-003-A3A5-A5-RUNTIME-FIX.md`.

## 2. Точный target

| Поле | Подтверждённое значение |
| --- | --- |
| Repository | `Shvachkomax/Tochka-Opori` |
| Worktree | `/Users/macintosh/Documents/ChatGPT/Точка опоры-sec-003-a3a5-integration` |
| Branch | `codex/sec-003-a3a5-integration` |
| HEAD | `350d3c812038df9f08b7cd01c715d758b2624f8b` |
| Parent | `a2e67431d7c0f31ca45e9e172fc95ac3e4ae6cea` |
| Vercel team | `team_jz62HvP7dHkV2B8RVFGPzRom` / `maxim-shvachko-s-projects` |
| Vercel project | `tochka-opori-test` / `prj_BSzyfSJjjrCTI0RieWuVxR8qh3el` |
| Vercel environment | Preview |
| Supabase Test | `eehyehlhiyztciaezaus` / `Tochka-Opori-Preview-Test` |

Vercel Git context по-прежнему связывает repository только с
`tochka-opori-test`; другой связанный project относится к другому repository.
Production и white-label target не использовались.

## 3. Локальный preflight

### 3.1 Git и локальная Vercel-привязка

- local HEAD, branch и remote ref совпали с утверждённым SHA;
- `git diff --check` и `git diff --cached --check` прошли;
- `vercel.json` содержит exact rule
  `git.deploymentEnabled["codex/sec-003-a3a5-integration"] = false`;
- tracked/staged изменений нет; присутствовали только шесть ожидаемых
  untracked release reports предыдущих этапов;
- `.vercel/project.json` указывает на exact team/project;
- `.env.local` и `.vercel/` покрыты `.gitignore`;
- `.env.local` содержит только имя `VERCEL_OIDC_TOKEN`; значение не выводилось;
- права `.env.local` ограничены с `0644` до `0600`;
- основной worktree не изменялся.

### 3.2 Exact clean source

Deployment source был подготовлен в уникальном `/private/tmp` clone:

- HEAD и parent совпали с таблицей выше;
- branch — exact integration branch;
- status — clean;
- origin локально направлен на официальный GitHub repository;
- `.env.local`, `.vercel/` и untracked reports отсутствовали;
- dry manifest: `625` файлов, `9,533,426` bytes;
- exact OIDC-token scan: `627` локальных source files, совпадений `0`;
- поиск `sb_secret_`, OpenAI key prefixes, JWT и присвоения
  `VERCEL_OIDC_TOKEN` в source: совпадений `0`.

Gitleaks отметил `16` generic-api-key candidates. Все они локализованы в
tracked Test/SQL fixtures и являются именованными synthetic
`attempt_key`/`creation_idempotency_key`/test token literals. Реальные key
prefixes отдельным scan не обнаружены. Значения candidates не выводились.

### 3.3 Локальная проверка кода

| Проверка | Результат |
| --- | --- |
| Release configuration matrix | PASS |
| Universal Runtime Isolation | PASS, 51 checks, mocked/no network |
| Key Attestation | PASS, 19 checks, mocked/no network |
| Practice Financial Modes | PASS |
| Full `npm run build` | PASS |
| A3.8.1 / A3.8.2 / A3.9 | PASS внутри build |
| My Practice suites | PASS внутри build |
| A5 medical record / patient draft | PASS внутри build |

Первый restricted build дошёл до Vite и получил sandbox `EPERM` на
`node_modules/.vite-temp`; повтор с разрешённой локальной записью завершился
exit `0`. Это ограничение sandbox, а не дефект кода.

## 4. Effective Preview configuration до deployment

Read-back без расшифровки показал ровно восемь entries с scope
`Preview + codex/sec-003-a3a5-integration`:

| Variable | Type | Scope |
| --- | --- | --- |
| `DEPLOYMENT_PURPOSE` | Config | exact branch Preview |
| `EXPECTED_VERCEL_GIT_COMMIT_REF` | Config | exact branch Preview |
| `EXPECTED_SUPABASE_SERVICE_ROLE_KEY_SHA256` | Sensitive | exact branch Preview |
| `MY_PRACTICE_REQUIRE_TEST_DB` | Config | exact branch Preview |
| `MY_PRACTICE_SERVER_ENABLED` | Config | exact branch Preview |
| `MY_PRACTICE_ALLOWED_SUPABASE_REF` | Config | exact branch Preview |
| `VITE_ENABLE_MY_PRACTICE_PILOT` | Config | exact branch Preview |
| `VITE_ENABLE_MY_PRACTICE_SERVER_UI` | Config | exact branch Preview |

Общие Preview entries `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`,
`EXPECTED_SUPABASE_PROJECT`, `CONTINUATION_SECRET_PEPPER` и
`CLIENT_API_SIGNING_SECRET` присутствуют по metadata. Sensitive values не
извлекались.

`MY_PRACTICE_FINANCIAL_MODE` отсутствует во всех проверенных branch entries и
не создавался. Branch `SITE_URL` отсутствует; inherited common Preview value
не принимался как target URL.

Project protection на момент публикации:

- SSO / Vercel Authentication: enabled;
- protection scope: `all_except_custom_domains`;
- password protection: disabled;
- trusted IPs: disabled;
- project `live=false`;
- Node runtime: `24.x`.

## 5. Supabase preflight

| Контроль | Результат |
| --- | --- |
| Exact project | `eehyehlhiyztciaezaus` |
| Status | `ACTIVE_HEALTHY` |
| Region | `eu-west-1` |
| PostgreSQL | `17.6.1.155` |
| Local migrations | `50` |
| Remote migrations | `50` |
| Distinct remote versions | `50` |
| Pending | `0` |
| Last migration | `20261123223548 / sec_003_health_bootstrap` |

Schema, ledger и migration state не изменялись.

## 6. Первый protected cloud Preview

Deployment выполнен из clean source через Vercel cloud build, без `--prod`,
`--prebuilt`, `--force`, env/build-env overrides, alias, promotion или domain
assignment.

| Поле | Результат |
| --- | --- |
| Deployment ID | `dpl_DLKVRLkBkMaX5JLqHaDbMXDCaUYx` |
| Generated URL | `https://tochka-opori-test-ray81ydqp-maxim-shvachko-s-projects.vercel.app` |
| Inspector | `https://vercel.com/maxim-shvachko-s-projects/tochka-opori-test/DLKVRLkBkMaX5JLqHaDbMXDCaUYx` |
| State | `READY` |
| Project ID | `prj_BSzyfSJjjrCTI0RieWuVxR8qh3el` |
| Target | Preview (`target=null` в Vercel deployment record) |
| Source | CLI manual deployment |
| Git ref metadata | `codex/sec-003-a3a5-integration` |
| Git SHA metadata | `350d3c812038df9f08b7cd01c715d758b2624f8b` |
| Aliases | `[]` |

Cloud build повторно выполнил полный `npm run build`; security, A3/A5, My
Practice и Vite build прошли. Production deployment и Git auto-deployment не
запускались.

Protection gate:

- unauthenticated request: HTTP `302` на Vercel SSO до приложения;
- authenticated `vercel curl` к exact generated URL: HTTP `200`;
- Deployment Protection не отключалась и permanent bypass не создавался.

## 7. Runtime gate и блокирующий дефект

До любых операций с пациентскими данными выполнен один read-only запрос:

```json
{"action":"getServicePricing","module":"support"}
```

Endpoint: exact protected Preview `/api/session`.

Фактический результат:

```text
HTTP 500
{"ok":false,"error":"Ошибка загрузки тарифов."}
```

Runtime log deployment `dpl_DLKVRLkBkMaX5JLqHaDbMXDCaUYx`, request
`7b879-1795751221134-dbb3aa03e850`:

```text
handleGetServicePricing error: Runtime isolation: server credential fingerprint mismatch
```

Source-controlled order проверки: `getSupabase()` вызывает universal
`assertRuntimeDatabaseIsolation()` до `createClient()`. Поэтому mismatch
доказывает fail-closed поведение и одновременно означает:

- Supabase client для запроса не создан;
- Test DB binding runtime не доказан;
- Production DB не могла быть затронута этим запросом;
- read-only catalog query до Supabase не дошёл;
- наличие Preview/HTTP `200` на static app не является E2E PASS.

### Runtime gate matrix

| Gate | Статус | Доказательство |
| --- | --- | --- |
| Preview provenance | PASS | exact project/ref/SHA, `READY`, aliases `[]` |
| Deployment Protection | PASS | unauthenticated `302` SSO; authenticated root `200` |
| Runtime Isolation | FAIL-CLOSED | credential fingerprint mismatch |
| Key Attestation | FAIL | effective runtime key не совпал с expected fingerprint |
| Test DB binding | NOT ESTABLISHED | client не создан |
| Financial Isolation metadata | PASS | financial mode unset |
| Financial Isolation runtime | NOT RUN | остановка на Gate 1 |

## 8. Остановка E2E

После runtime failure не запускались:

1. Health bootstrap;
2. Support/Health continuation exchange и rotation;
3. patient cabinets, histories и diaries;
4. A3 links/invitations/revoke;
5. A5 encounter/history/draft;
6. My Practice login/workspace/catalog/schedule;
7. patient/specialist/organization/module negative matrix;
8. booking/payment/confirmation fail-closed mutation;
9. browser E2E.

Платные AI-вызовы, voice/live connections, реальные платежи и финансовые
mutations: `0`.

Четыре acceptance URL не представлены: ни один кабинет не был проверен после
обязательного runtime gate.

## 9. SITE_URL и число deployments

Branch `SITE_URL` не создан, потому что первый deployment не прошёл Runtime
Isolation/Key Attestation. Inherited common Preview `SITE_URL` не изменялся.

Финальный read-back:

- branch entries: ровно `8`;
- branch `SITE_URL`: `0`;
- branch `MY_PRACTICE_FINANCIAL_MODE`: `0`;
- exact branch+SHA deployments: ровно `1`;
- второй deployment: не выполнялся.

Текущий generated URL нельзя использовать как `SITE_URL` или acceptance
target: его DB runtime заблокирован.

## 10. Данные и очистка

Run ID для E2E не создавался. Пациентские, специалистские, организационные,
A3/A5 и My Practice записи не создавались. Единственный API gate завершился до
создания Supabase client.

Следовательно:

- synthetic DB rows этого этапа: `0`;
- DB cleanup: не требуется;
- broad `DELETE`, `TRUNCATE`, reset и DDL: `0`;
- ledger после остановки: `50/50`, pending `0`;
- Supabase status после остановки: `ACTIVE_HEALTHY`.

Локальный temporary clone и redacted gitleaks report в созданном для этапа
каталоге `/private/tmp` точечно удалены после оформления доказательств.

## 11. Конкретный blocker и минимальное действие владельца

Независимо рассчитанный fingerprint в branch Sensitive entry не соответствует
effective inherited common Preview `SUPABASE_SERVICE_ROLE_KEY` byte-for-byte.
Metadata не позволяет определить, является ли common key устаревшим/другим или
fingerprint был получен от другой версии Test key.

Безопасный порядок восстановления:

1. Вне чата и логов подтвердить в Supabase Dashboard exact Test project
   `eehyehlhiyztciaezaus` и действующий `sb_secret` server key.
2. В secure local context повторить независимый
   `npm run verify:preview-key -- --clipboard`; ожидаются
   `VERIFIED_TEST_PROJECT` и `PASS`.
3. Установить byte-for-byte соответствие effective branch runtime:
   - либо branch-scope повторно внести **тот же подтверждённый Test key** как
     Sensitive `SUPABASE_SERVICE_ROLE_KEY` вместе с matching independently
     verified fingerprint;
   - либо, если provenance inherited common Preview key доказан отдельно,
     исправить только branch fingerprint на fingerprint именно этого key.
4. Не читать Sensitive value обратно, не вычислять expected fingerprint из
   непроверенного runtime key, не менять common Preview/Production и не
   выполнять ротацию.
5. После env correction вручную создать новый Preview того же SHA и первым
   запросом повторить только read-only `getServicePricing` gate.
6. Только после HTTP `200` и отсутствия `RUNTIME_ISOLATION_BLOCKED` выбрать
   generated protected URL прошедшего deployment, создать branch `SITE_URL` и
   выполнить следующий deployment того же SHA для A3 invitation E2E.

## 12. Остаточные риски

1. Effective service key/fingerprint binding не совпадает; весь DB runtime
   текущего deployment закрыт.
2. Current protected deployment существует, но непригоден для acceptance и не
   должен считаться E2E PASS.
3. Health AI-success branch нельзя проверять без платного provider credential;
   после remediation допустим только сохранённый fallback path без paid call.
4. До A5 write по-прежнему нужен exact reusable fixture либо согласованный
   точечный cleanup, не ослабляющий append-only policy.
5. Financial mode metadata подтверждён как unset, но runtime mutation refusal
   не проверен из-за более раннего stop gate.
6. Browser и четыре cabinet links остаются непроверенными.

## 13. Неизменённые границы

Не выполнялись:

- Production deployment, promotion, alias или custom domain assignment;
- commit, push или merge;
- включение Git auto-deploy;
- изменение кода приложения, schema, migrations или ledger;
- изменение common Preview или Production variables;
- изменение/ротация server key, pepper или signing secret;
- изменение финансового режима;
- отключение Runtime Isolation, Key Attestation или Deployment Protection;
- изменение `qwen-r234b-preaudit.md`;
- изменение основной рабочей копии.

## 14. Исторический вердикт до recovery

**BLOCKED — KEY ATTESTATION RUNTIME MISMATCH**

Protected Preview и protection gate готовы, но mandatory Runtime Isolation
остановил первый DB-backed запрос из-за несовпадения fingerprint. До
byte-for-byte согласования independently verified Test key и branch fingerprint
переходить к E2E, manual acceptance, Release Gate или Production нельзя.

## 15. Recovery point и effective branch configuration

Владелец добавил ранее независимо проверенный Test `sb_secret` как Sensitive
`SUPABASE_SERVICE_ROLE_KEY` в exact scope
`Preview + codex/sec-003-a3a5-integration`. Значение не читалось и не
выводилось. Read-back metadata до первого recovery deployment показал девять
branch-scoped entries, включая согласованную пару server key/fingerprint.

После успешных runtime gates добавлен только branch-scoped `SITE_URL`. Финальный
read-back содержит десять entries:

| Variable | Type | Scope |
| --- | --- | --- |
| `DEPLOYMENT_PURPOSE` | plain | exact branch Preview |
| `EXPECTED_VERCEL_GIT_COMMIT_REF` | plain | exact branch Preview |
| `EXPECTED_SUPABASE_SERVICE_ROLE_KEY_SHA256` | Sensitive | exact branch Preview |
| `SUPABASE_SERVICE_ROLE_KEY` | Sensitive | exact branch Preview |
| `MY_PRACTICE_REQUIRE_TEST_DB` | plain | exact branch Preview |
| `MY_PRACTICE_SERVER_ENABLED` | plain | exact branch Preview |
| `MY_PRACTICE_ALLOWED_SUPABASE_REF` | plain | exact branch Preview |
| `VITE_ENABLE_MY_PRACTICE_PILOT` | plain | exact branch Preview |
| `VITE_ENABLE_MY_PRACTICE_SERVER_UI` | plain | exact branch Preview |
| `SITE_URL` | plain | exact branch Preview |

`SITE_URL` указывает на первый recovery deployment, который прошёл все четыре
runtime gates:
`https://tochka-opori-test-nkq587ygi-maxim-shvachko-s-projects.vercel.app`.
Сгенерированная A3 invitation URL начиналась с этого exact protected origin.

`MY_PRACTICE_FINANCIAL_MODE` отсутствует. Общие Preview и Production variables
не менялись; server key, pepper и signing secret не извлекались и не
ротировались.

## 16. Recovery deployment chain

Все deployments созданы вручную cloud build из SHA
`350d3c812038df9f08b7cd01c715d758b2624f8b`, без `--prod`, promotion, alias,
custom domain и local prebuilt.

| Deployment | URL suffix | Git context | Результат |
| --- | --- | --- | --- |
| `dpl_CzujVSqLVXz8AJLbEAhDfU3fTaJC` | `nkq587ygi` | exact branch/SHA | четыре runtime gates PASS; выбран как fixed `SITE_URL` |
| `dpl_HRVpQTda6EGfRgkx1wa3YWEK8XN8` | `41o6kx16z` | CLI source без Git metadata | fail-closed: `Vercel Git ref is missing`; данные не создавались |
| `dpl_HLtKv7gGjfPVcZ2LMthestPmX1Ua` | `iz3ql9061` | ref/SHA без `githubDeployment=1` | branch env не применён; fail-closed до данных |
| `dpl_FvEUcPByFKCLBKWzaiHZ5XpJodUJ` | `evdec0pwb` | exact ref/SHA + `githubDeployment=1` | финальный E2E target, `READY` |

Финальный target:

| Поле | Значение |
| --- | --- |
| URL | `https://tochka-opori-test-evdec0pwb-maxim-shvachko-s-projects.vercel.app` |
| Inspector | `https://vercel.com/maxim-shvachko-s-projects/tochka-opori-test/FvEUcPByFKCLBKWzaiHZ5XpJodUJ` |
| Project | `tochka-opori-test` / `prj_BSzyfSJjjrCTI0RieWuVxR8qh3el` |
| Target | Preview (`target=null`) |
| Git ref | `codex/sec-003-a3a5-integration` |
| Git SHA | `350d3c812038df9f08b7cd01c715d758b2624f8b` |
| Aliases | `[]` |

Deployment Protection сохранена: unauthenticated root — HTTP `302` на Vercel
SSO, authenticated root — HTTP `200`. Production и white-label projects не
затрагивались. Временные context-mismatch deployments не получили aliases и не
использовались для E2E данных.

## 17. Runtime gates

| Gate | Статус | Runtime evidence |
| --- | --- | --- |
| Runtime Isolation | PASS | exact `VERCEL_PROJECT_ID`, Preview purpose, Git ref и Test ref приняты runtime |
| Key Attestation | PASS | DB-backed handler прошёл fingerprint gate; mismatch log отсутствует |
| Test DB binding | PASS | `getServicePricing` вернул HTTP `200` и 7 Test rows; Supabase `eehyehlhiyztciaezaus` `ACTIVE_HEALTHY` |
| Financial Isolation | PASS | valid no-write mutation probe вернул HTTP `409`, `FINANCIAL_MODE_REQUIRED` |

Первый финансовый запрос без обязательных полей дал validation HTTP `400` и не
использован как доказательство. Повторный различающий запрос содержал все
подтверждения, не содержал `booking_id`, дошёл до financial gate и вернул exact
`FINANCIAL_MODE_REQUIRED`; DB write не создан. `payments_disabled` и
`test_credits` не активировались.

## 18. Support и Health API E2E

Run ID: `SEC003-E2E-1795756460151`. Использовались только синтетические данные.

### Support

| Проверка | Результат |
| --- | --- |
| client token, start/save session | PASS |
| conversation pairs/history save + load | PASS |
| daily check-in save + read | PASS |
| continuation exchange | PASS |
| patient cabinet | PASS |
| rotation | PASS |
| old continuation code | HTTP `401` |
| new continuation code | PASS |
| patient B → patient A cabinet | HTTP `403` |

### Health

| Проверка | Результат |
| --- | --- |
| atomic `bootstrap_health_intake` Test RPC | PASS |
| server credential generation + exchange | PASS |
| Health cabinet | PASS |
| diary save через `/api/analyze` с `run_ai:false` | PASS |
| save confirmation, daily log и history | PASS |
| rotation; old/new code | HTTP `401` / PASS |
| Support patient token → Health cabinet | HTTP `403` |

Полный `stage=intake_completed` не вызывался: текущий handler после bootstrap
обязательно вызывает AI provider, что прямо запрещено условиями этапа. Вместо
этого bootstrap выполнен через production RPC, а последующая цепочка — через
реальные API handlers. Это контролируемое покрытие без paid AI, а не PASS
AI-success ветки.

## 19. A3, isolation и My Practice

| Проверка | Результат |
| --- | --- |
| specialist A/B login + `me` | HTTP `200` |
| specialist invitation create/accept/list | HTTP `200`, status `accepted` |
| patient cabinet specialist link | PASS |
| Support/Health `listClients` | HTTP `200` |
| Support/Health client overview специалиста A | HTTP `200` |
| специалист B → Support пациента A | HTTP `403` |
| специалист B → Health пациента A | HTTP `403` |
| организация B → пациент организации A | HTTP `403` |
| Support ref как Health / Health ref как Support | HTTP `403` / `403` |
| My Practice empty workspace v0 → save v1 → reload | PASS |
| workspace специалиста B | собственный empty v0; данные A не раскрыты |
| My Practice bad Origin | HTTP `403` |
| server-side places/services list | HTTP `200` / `200` |

## 20. Блокирующий A5 defect

Обе реальные операции `saveMedicalEncounter` — Support и Health — вернули HTTP
`500`. Runtime log deployment `dpl_FvEUcPByFKCLBKWzaiHZ5XpJodUJ`:

```text
ReferenceError: isMyPracticeServerEnabled is not defined
at Object.enabled (file:///var/task/api/specialist.js:229:23)
```

Source evidence:

- `api/specialist.js:16` импортирует `handleMyPracticeWorkspace` и
  `isMyPracticeTestServerEnabled`, но не `isMyPracticeServerEnabled`;
- `api/specialist.js:224` использует отсутствующий symbol для patient draft;
- `api/specialist.js:229` использует его для A5 medical record.

Ошибка происходит до `save_medical_encounter_version`; проверка DB после двух
вызовов показала `medical_encounter_versions = 0`. Поэтому append-only medical
record не повреждён, но A5 и patient draft runtime неработоспособны. По правилу
stop-on-first-blocking-defect дальнейшие A5 и browser E2E остановлены.

## 21. Контролируемая очистка

Удалены только exact synthetic mutable rows этого run:

| Объект | Удалено |
| --- | ---: |
| sessions / specialist sessions | 3 / 9 |
| organizations / experts / memberships | 2 / 2 / 3 |
| patient assignments / invitations / access | 2 / 3 / 0 |
| Body client / intake / daily log | 1 / 1 / 1 |
| Support daily check-in | 1 |
| continuation credentials / exact failure counters | 2 / 2 |
| usage wallets / ledger / reservations | 3 / 3 / 0 |
| My Practice synthetic workspace | 1 |

Post-cleanup exact mutable residue: `0`. `TRUNCATE`, broad owner-independent
`DELETE`, DDL и schema changes не выполнялись.

В соответствии с append-only policy сохранены:

- `clinical_events`: `2` synthetic rows;
- `clinical_observations`: `4` synthetic rows;
- `medical_encounter_versions`: `0`.

## 22. Финальный control state

| Контроль | Результат |
| --- | --- |
| Supabase project | `eehyehlhiyztciaezaus`, `ACTIVE_HEALTHY` |
| Migration ledger | `50/50`, distinct `50`, pending `0` |
| Git branch / HEAD | exact `codex/sec-003-a3a5-integration` / `350d3c812038df9f08b7cd01c715d758b2624f8b` |
| Tracked/staged application changes | `0` |
| `.env.local` | ignored, mode `0600`, не опубликован |
| Branch env entries | `10`; exact Preview branch scope |
| `MY_PRACTICE_FINANCIAL_MODE` | absent |
| Deployment Protection | active (`302` unauthenticated / `200` authenticated) |
| Paid AI / voice / real payment calls | `0 / 0 / 0` |

## 23. Acceptance URLs и минимальное действие владельца

Четыре ссылки **не выдаются как проверенные acceptance links**, потому что
browser E2E не выполнялся после обязательной остановки на A5. Финальный
protected Preview остаётся пригодным для воспроизведения дефекта, но не для
manual acceptance sign-off.

Минимальный remediation отдельным разрешённым code-change этапом:

1. Добавить `isMyPracticeServerEnabled` в существующий import из
   `../lib/my-practice/workspace-handler.js` в `api/specialist.js`.
2. Запустить local A5/patient-draft tests и full build.
3. После отдельного согласования commit/push/deploy повторить protected Preview
   exact branch context.
4. Повторить четыре runtime gates, A5 Support/Health positive + stale/403
   matrix, затем browser E2E и только после этого представить четыре ссылки.

Код в рамках текущего задания не исправлялся: это прямо запрещено исходными
ограничениями. Release Gate, promotion и Production не затрагивались.

## 24. Финальный вердикт после recovery

**BLOCKED — A5 RUNTIME REFERENCE ERROR**

Key Attestation recovery успешен, Runtime/Test DB/Financial gates и основной
Support/Health/A3/My Practice API E2E прошли. Manual acceptance пока запрещён:
A5 и patient draft падают из-за отсутствующего runtime import, а browser E2E и
четыре проверенные кабинетные ссылки по stop-rule не завершены.

## 25. A5 runtime import recovery

Исходный SHA `350d3c812038df9f08b7cd01c715d758b2624f8b` получил один
минимальный application diff: в существующий import `api/specialist.js`
добавлен канонический export `isMyPracticeServerEnabled`. Дополнены только
регрессионные тесты и build script.

Новый commit:

- SHA: `23d96d39930977f58e1885be3269c1b9f5051ecd`;
- parent: `350d3c812038df9f08b7cd01c715d758b2624f8b`;
- message: `fix: restore A5 specialist runtime feature gate`;
- diff: `4 files changed, 131 insertions(+), 3 deletions(-)`.

Новый route-level тест дал RED на старом SHA (`ReferenceError`, HTTP `500`
вместо `401`) и GREEN после import. SEC-003/FIX2, Runtime Isolation, Key
Attestation, A3, My Practice, Financial Isolation, A5 unit/handler matrix и
полный `npm run build` прошли. `git diff --check` и staged `gitleaks` прошли.

## 26. Push и manual Preview

`git.deploymentEnabled=false` сохранён. Обычный push выполнен только в
`codex/sec-003-a3a5-integration`; remote ref совпал с новым SHA. Автоматический
deployment после push не появился.

Из clean clone выполнен один manual cloud build:

| Поле | Значение |
| --- | --- |
| Deployment | `dpl_Dx2d58BuUbE129zSNMcuhUwGUfXw` |
| URL | `https://tochka-opori-test-787313kx2-maxim-shvachko-s-projects.vercel.app` |
| State / target | `READY` / Preview (`target=null`) |
| Git ref / SHA | exact branch / `23d96d39930977f58e1885be3269c1b9f5051ecd` |
| Aliases | `[]` |

Deployment Protection: unauthenticated `302`, authenticated `200`. Production,
promotion, alias и custom domain не затрагивались. Branch env осталось `10`,
`SITE_URL` не менялся, financial mode отсутствует.

## 27. Runtime gates нового SHA

| Gate | Результат |
| --- | --- |
| Runtime Isolation | PASS |
| Key Attestation | PASS |
| Test DB binding | PASS — pricing HTTP `200`, 7 Test rows |
| Financial Isolation | PASS — HTTP `409`, `FINANCIAL_MODE_REQUIRED` |

Платные AI/voice/payment вызовы не выполнялись.

## 28. Второй блокирующий A5 defect

Run `A5-ACCEPT-1795759156796`: specialist A/B login и `me`, затем Support и
Health `listClients` прошли HTTP `200`. Первый реальный A5 Support
`saveMedicalEncounter` вернул:

```text
HTTP 403
Пациент не определён.
```

Прежний `ReferenceError` в runtime logs отсутствует. DB проверка показала
`medical_encounter_versions = 0` для обоих новых encounter IDs.

Подтверждённая цепочка:

1. `enforce_patient_assignment_identity` очищает `public_code` при наличии
   canonical `owner_type/owner_id`.
2. Актуальный invitation RPC создаёт именно такую owner-scoped Support связь.
3. Resolver возвращает проверенные owner fields, но `publicCode = null`.
4. `authorizeMedicalRecord` всё равно отказывает без `publicCode` и не
   использует уже авторизованную canonical identity.

Legacy public-code-only fixture не использовалась как обход. Это дало бы PASS
на устаревшей форме связи и не проверило бы фактическую A3/A5 интеграцию.

## 29. Stop-rule и browser E2E

После первого блокирующего HTTP `403` не запускались A5 Health, history/stale
matrix, patient drafts, continuation/diary/invitations/My Practice compatibility
нового SHA и четыре browser flows. Результаты предыдущего SHA не выданы за
повторный PASS. Проверенные acceptance URLs не предоставляются.

## 30. Очистка и append-only

Exact-ID cleanup удалил все mutable fixtures нового run. Post-cleanup residue:
`0` для организаций, экспертов, memberships, assignments, sessions,
Body clients, specialist sessions и связанных mutable объектов.

Новых append-only строк не создано:

- medical encounter versions: `0`;
- clinical events: `0`;
- clinical observations: `0`.

Ранее согласованные `2` events и `4` observations сохранены. Supabase
`ACTIVE_HEALTHY`; ledger local/remote `50/50`, distinct `50`, pending `0`.

## 31. Минимальный remediation

Нужен отдельный согласованный code-fix: A5 authorization должен использовать
owner identity только из уже проверенной assignment/access row, сохранив
`public_code` как legacy fallback. Request body не должен получать право
передавать owner ID. Требуются реальные route-level tests canonical Support
assignment/access, затем новый protected Preview и полный API/browser E2E.

## 32. Актуальный вердикт

**BLOCKED — A5 SUPPORT CANONICAL OWNER RESOLUTION**

Import recovery успешен, но обязательный A5/A3 canonical relationship path не
работает. Release Gate, manual acceptance sign-off и Production остаются
закрыты.

## 33. Canonical owner integration recovery

Разделы 1–32 сохранены как история предыдущих этапов. Актуальный этап подробно
описан в `SEC-003-A3A5-CANONICAL-OWNER-FIX.md`.

Исходный SHA `23d96d39930977f58e1885be3269c1b9f5051ecd` получил единый trusted
relationship resolver. Canonical identity берётся только из уже проверенной
active `patient_assignments`/`patient_access` row. Request owner fields не
участвуют в решении. Canonical и legacy формы взаимоисключающие; historical
fallback разрешён только для Support и только по `public_code` из trusted row.

Новый commit:

- SHA: `ea7e7bad614c1ee59ab2a56a3ece6f3d6b1148d8`;
- parent: `23d96d39930977f58e1885be3269c1b9f5051ecd`;
- message: `fix: authorize A5 through canonical patient ownership`;
- diff: `4 files changed, 711 insertions(+), 103 deletions(-)`.

Route-level test воспроизвёл старый canonical Support HTTP `403` на исходном
SHA и прошёл после исправления. Полные SEC-003/FIX2, Runtime Isolation, Key
Attestation, A3, A5, longitudinal, medication, My Practice, Financial
Isolation, build, diff и secret-scan проверки прошли.

## 34. Push и новый protected Preview

`git.deploymentEnabled=false` сохранён. Обычный push выполнен только в
интеграционную ветку; финальный remote ref совпал с новым SHA. Git auto-deploy
не появился.

Из clean source выполнен один manual cloud deployment:

| Поле | Значение |
| --- | --- |
| Deployment | `dpl_entjvd8M4nctwe5vzdTzLKZQEMVr` |
| URL | `https://tochka-opori-test-3rsl6e92b-maxim-shvachko-s-projects.vercel.app` |
| State / target | `READY` / Preview (`target=null`) |
| Git ref / SHA | exact branch / `ea7e7bad614c1ee59ab2a56a3ece6f3d6b1148d8` |
| Source / aliases | manual CLI / `[]` |

SSO protection сохранена (`302` unauthenticated, `200` authenticated), project
остаётся `live=false`. Production, promotion, alias и custom domain не
затрагивались.

## 35. Runtime gates SHA `ea7e7ba…`

| Gate | Результат |
| --- | --- |
| Runtime Isolation | PASS |
| Key Attestation | PASS |
| Test DB binding | PASS — pricing HTTP `200`, 7 Test rows |
| Financial Isolation | PASS — HTTP `409`, `FINANCIAL_MODE_REQUIRED` |
| Deployment Protection | PASS |

Financial mode остался unset. Paid AI, voice и real payment calls:
`0 / 0 / 0`.

## 36. API E2E до нового blocker

Run `SEC003-CFIX-20261127-01` прошёл:

- Support bootstrap/save, conversation history, check-in, continuation
  exchange/rotation и cabinet;
- Health atomic bootstrap, diary с `run_ai:false`, onboarding, history,
  continuation exchange/rotation и cabinet;
- patient A/B и Support/Health token isolation;
- patient-reported medication write для обоих модулей;
- specialist A/B login, `me` и isolated client lists;
- A3 invitation create/validate/accept;
- configured protected `SITE_URL` exact origin и доступность;
- My Practice v0 → v1 → repeat read, specialist isolation, bad Origin denial,
  places/services list;
- canonical Support A5 write HTTP `200` и repeat read version `1` HTTP `200`.

Следовательно, предыдущий blocker **A5 SUPPORT CANONICAL OWNER RESOLUTION**
устранён в реальном runtime. Canonical assignment имела `public_code = null`;
legacy bypass не использовался.

Два My Practice HTTP `400` до PASS были ошибками test payload и исправлены в
harness согласно существующему contract. Application code/configuration при
этом не менялись.

## 37. Новый blocker: stale-version retry loop

Обязательный следующий сценарий повторил Support A5 save с тем же
`encounter_id` и `expected_version = 0`. Ожидался HTTP `409`; фактически первый
request завис более двух минут, а независимый probe с жёстким timeout завершён
`TimeoutError` через `45 005 ms` без HTTP response.

DB version count остался `1`: побочного append-only write нет.

Причина подтверждена source и Supabase logs. RPC сообщает обычный revision
conflict retryable кодом `40001`. PostgREST 14.5 повторяет его вместо возврата
приложению:

| Evidence | Значение |
| --- | --- |
| SQLSTATE / context | `40001` / `save_medical_encounter_version` RAISE |
| Error count | не менее `665` в наблюдавшемся окне |
| Backend processes / sessions | `4 / 4` |
| Query IDs | `1` |
| Window | `07:02:34.488Z–07:13:47.953Z` |

API mapping `40001 → 409` не достигается, поскольку RPC не возвращается.
Дефект не связан с canonical authorization и требует отдельной forward-only
migration функции с non-retryable application conflict contract. Schema в
этом этапе не изменялась.

Orphaned retry продолжал появляться после завершения HTTP clients. Для
операционной cleanup применена bounded cancellation только к active PostgREST
calls этой функции. Финальная проверка показала `0` actual A5 RPC backends,
`0` active/idle-aborted sessions, `0` waiting locks и `0` granted advisory
locks. Это не засчитывается как PASS stale-write.

## 38. Stop-rule

После повторного подтверждения зависания не выполнялись:

- A5 Health write/read/stale;
- оставшаяся cloud 401/403 A5 matrix;
- patient draft, overview, professional analysis и timeline после записи;
- browser invitation, два patient cabinets и два specialist cabinet flows.

Четыре ссылки не представлены как acceptance links. Наличие working Preview
не считается browser E2E PASS.

## 39. Cleanup run `SEC003-CFIX-20261127-01`

Точечно удалены owner-addressable mutable fixtures:

- sessions `3`, specialist sessions `7`;
- organizations `2`, memberships `2`, expert B `1`;
- assignments `3`, invitations `1`, patient access `0`;
- Body client/intake/log/onboarding `1/1/1/1`;
- Support check-in `1`;
- continuation credentials `3`;
- My Practice workspace `1`;
- unused test wallets/initial-credit ledger rows `3/3`.

Post-cleanup count этих objects — `0`. Expert A сохранён только как FK anchor
для immutable A5 version и отключён (`is_active=false`); его sessions удалены.

Append-only/audit остатки не изменялись:

- `clinical_events`: `2`;
- `clinical_observations`: `5`;
- `medical_encounter_versions`: `1`;
- patient medication orders/events/reference matches: `2/2/2`.

Два HMAC rate-limit counters без owner FK не удалялись по одному временному
диапазону, чтобы не затронуть возможный чужой Test traffic. Broad delete,
TRUNCATE, DDL и mutation immutable rows не выполнялись. Временные scripts
удалены. Runaway A5 RPC и связанные locks финально отсутствуют.

## 40. Финальный control state

| Контроль | Результат |
| --- | --- |
| Supabase | exact Test project, `ACTIVE_HEALTHY` |
| Migration ledger | local/remote `50/50`, distinct `50`, pending `0` |
| Local/remote branch SHA | `ea7e7bad614c1ee59ab2a56a3ece6f3d6b1148d8` |
| Deployment | exact SHA, `READY`, Preview, aliases `[]` |
| Runtime/Key/Test DB/Financial | PASS / PASS / PASS / PASS |
| Deployment Protection | active |
| Financial mode | unset |
| Paid AI / voice / real payments | `0 / 0 / 0` |

## 41. Минимальное продолжение

Нужен отдельный согласованный schema/runtime этап:

1. forward-only migration, заменяющая только
   `save_medical_encounter_version`;
2. non-retryable application conflict code вместо `40001` для stale version;
3. узкое API mapping на HTTP `409`;
4. настоящий PostgREST regression с bounded response time и unchanged version
   count;
5. новый protected Preview и повтор незавершённой API/browser matrix.

Таблицы, owner model, данные и access policy менять для этого не требуется.

## 42. Актуальный вердикт

**BLOCKED — A5 STALE VERSION RETRY LOOP**

Canonical owner integration fix подтверждён. Manual acceptance и Release Gate
остаются закрыты из-за неограниченного retry ожидаемого stale conflict и
невыполненной после него browser matrix.

## 43. Revision conflict recovery

Разделы 1–42 сохранены как история последовательных блокеров. Актуальный этап
подробно описан в `SEC-003-A3A5-REVISION-CONFLICT-FIX.md`.

Для business stale-version conflict создана одна forward-only migration:

- файл: `20261127074341_a5_revision_conflict_pt409.sql`;
- SHA-256: `0c7e400e426d4a140a46e05e9ac817c579165f58f0c38081a7e90c2aa336c1ac`;
- изменена только `public.save_medical_encounter_version`;
- обе stale ветки используют non-retryable `PT409` вместо `40001`;
- signature, `jsonb` result, owner `postgres`, `SECURITY INVOKER`, empty
  `search_path`, ACL, advisory lock, owner/scope checks и append-only insert
  сохранены.

Узкий HTTP handler добавил `PT409 → 409`, сохранив безопасный текст и legacy
mapping `40001`/`23505`. Глобальной замены `40001` не выполнялось.

## 44. Local matrix, commit и Test migration

Изолированная DB проверила Support/Health write/read, v1/v2, stale `PT409`,
конкурентный same-version write (`1 success / 1 conflict`), отсутствие лишней
версии, сохранность истории, unauthorized/scope/module/org denials, generic
error response и отсутствие legacy bypass.

SEC-003/FIX2, Runtime Isolation `51`, Key Attestation `19`, A3, A5, My
Practice, Financial Isolation, full build, diff/JSON/node checks и gitleaks
прошли.

Новый commit:

- SHA: `af3aed969d1e705a18e7956982ab85f61d848dc8`;
- parent: `ea7e7bad614c1ee59ab2a56a3ece6f3d6b1148d8`;
- message: `fix(a5): stop retrying revision conflicts`;
- diff: `4 files changed, 54 insertions(+), 3 deletions(-)`.

Обычный push выполнен только в integration branch, без force. Remote ref
совпал с SHA; `git.deploymentEnabled=false` сохранён, auto-deploy не появился.

Preflight подтвердил exact Test ref, `ACTIVE_HEALTHY`, ledger `50/50`,
runaway/locks `0/0`, backup младше `5 h`, Supabase CLI `2.109.1`, отсутствие
blocking incidents и exact dry-run ровно одной migration. Штатный apply
выполнен один раз, без repair/reapply. После apply:

- ledger local/remote `51/51`, distinct `51`, pending `0`;
- last migration `20261127074341`;
- финальный dry-run: remote up to date;
- RPC OID `28787`, owner/security/search_path/ACL сохранены;
- remote definition содержит `PT409` и не содержит `40001`.

## 45. Первый current-SHA Preview и bounded conflict

| Поле | Значение |
| --- | --- |
| Deployment | `dpl_HpYFiGe1Div16g7FKK95CW5nmzkp` |
| URL | `https://tochka-opori-test-6c3s66js3-maxim-shvachko-s-projects.vercel.app` |
| Git ref / SHA | exact branch / `af3aed969d1e705a18e7956982ab85f61d848dc8` |
| State / target | `READY` / Preview |
| Source / aliases | manual CLI / `[]` |

Runtime Isolation, Key Attestation и Test DB binding прошли реальным pricing
handler: HTTP `200`, `7` Test rows. Financial Isolation — HTTP `409`,
`FINANCIAL_MODE_REQUIRED`, write `0`. Deployment Protection осталась active.

Обязательный ограниченный stale test:

| Evidence | Результат |
| --- | --- |
| Client hard timeout | `10 s` |
| Stale response | HTTP `409` |
| Wall time | `4.236659 s` |
| Version count | `1`, extra rows `0` |
| Active/transaction backends | `0` |
| Waiting/advisory locks | `0 / 0` |
| Exact log window | `1` Revision conflict, `0` SQLSTATE `40001` |

Серверная операция завершилась сама; cancellation/restart не применялись.

## 46. Завершённая API/browser матрица

Основной run: `SEC003-RCFIX-ACCEPT-1795768194585`.

### Support и Health

- Support client token/start/save, conversation history, cabinet, check-in,
  practices и continuation exchange/rotation — PASS;
- старый continuation code — `401`, новый — `200`;
- Health atomic bootstrap, server credential rotation, cabinet, diary
  `run_ai:false`, list/history/browser render — PASS;
- patient B и cross-module attempts — `403`;
- платные AI/voice calls отсутствовали.

### A3, A5 и My Practice

- specialist login, invitation create/accept/list и canonical assignment —
  PASS;
- Support A5 v1/v2/stale: `200/200/409`, stale `1701 ms`, versions `[1,2]`;
- Health A5 v1/v2/stale: `200/200/409`, stale `1190 ms`, versions `[1,2]`;
- logs трёх deliberate stale requests: `3` Revision conflict, `0` `40001`;
- medical cards/history в двух specialist browser flows — PASS;
- My Practice v0 → v1 → reload, stale workspace `409`, unauthorized org deny
  и private server UI — PASS;
- financial mode unset, booking/payment fail-closed.

### Isolation и browser

- specialist B другой организации увидел `0` clients A;
- Support/Health/A5 access к пациентам A — `403`;
- wrong patient/org/module контексты не раскрыли данные;
- Support patient cabinet показал continuation/history/check-in/practice;
- Health patient cabinet показал diary (`70.2 kg`, `4321` steps);
- Support/Health specialist cabinets показали пациентов и A5 history;
- privacy masking сработал.

Один invalid harness payload `helpfulness='helpful'` получил constraint `23514`
и HTTP `500`, не создав row. После замены на контрактное `helped` запрос и
read прошли. Это неблокирующая ошибка test payload.

## 47. SITE_URL и финальный current-SHA Preview

После полного E2E выявлено, что branch `SITE_URL` всё ещё указывал на старый
deployment SHA `350d3c…`. Изменена только exact branch Preview variable:
`SITE_URL` теперь указывает на первый защищённый current-SHA origin
`6c3s66js3`. Common Preview, Production и secrets не менялись.

Для подхвата env выполнен один повторный deployment того же SHA:

| Поле | Значение |
| --- | --- |
| Deployment | `dpl_98GpeXzWXtXshcpWMn22UdfCX9ev` |
| URL | `https://tochka-opori-test-ptvbzm4oc-maxim-shvachko-s-projects.vercel.app` |
| Inspector | `https://vercel.com/maxim-shvachko-s-projects/tochka-opori-test/98GpeXzWXtXshcpWMn22UdfCX9ev` |
| State / target | `READY` / Preview (`target=null`) |
| Git ref / SHA | exact branch / `af3aed969d1e705a18e7956982ab85f61d848dc8` |
| Source / aliases | manual CLI / `[]` |

Deployment Protection: `302` unauthenticated / `200` authenticated. Final
Preview повторно прошёл pricing `200 + 7 rows` и financial no-write
`409 FINANCIAL_MODE_REQUIRED`. Deployment list для exact SHA содержит ровно
два ожидаемых manual Preview; auto-deploy отсутствует.

Invitation, созданная на финальном Preview, получила origin первого
current-SHA Preview, browser показал правильного синтетического специалиста,
real API accept вернул `200`, а specialist browser после refresh показал
`Принято`. Токены/codes в отчёт не включены.

## 48. Cleanup и финальный контроль

После основного run exact mutable residue — `0`. Expert/org anchors для
immutable A5 versions оставлены inactive. Сохранены append-only rows run:

- clinical events `3`;
- clinical observations `8`;
- medical encounter versions `5`.

Глобальные totals: `53→56`, `36→44`, `1→6` соответственно.

Отдельный SITE_URL smoke-run полностью очищен: session, assignment, wallet,
initial-credit ledger, `2` invitations, specialist session, `7` default
availability rows, expert/org/membership — post-cleanup `0`. Он не создал
clinical append-only rows; global totals остались `56/44/6`.

Финальное состояние:

| Контроль | Результат |
| --- | --- |
| Supabase | `ACTIVE_HEALTHY` |
| Ledger | `51/51`, distinct `51`, pending `0` |
| A5 backends / waiting locks / advisory locks | `0 / 0 / 0` |
| Local / remote SHA | `af3aed969d1e705a18e7956982ab85f61d848dc8` |
| Final deployment | exact SHA, `READY`, aliases `[]` |
| Runtime error/fatal logs финального Preview | `0` |
| Paid AI / voice / payments | `0 / 0 / 0` |
| Production / promotion / merge | не выполнялись |

## 49. Проверенные acceptance links

Ссылки защищены Vercel Authentication. Все четыре дали authenticated HTTP
`200` на финальном Preview и визуально проверены в Chrome.

| Кабинет | Вход пациента | Вход специалиста |
| --- | --- | --- |
| Support | `https://tochka-opori-test-ptvbzm4oc-maxim-shvachko-s-projects.vercel.app/` | `https://tochka-opori-test-ptvbzm4oc-maxim-shvachko-s-projects.vercel.app/specialist?module=support` |
| Health | `https://tochka-opori-test-ptvbzm4oc-maxim-shvachko-s-projects.vercel.app/?module=body` | `https://tochka-opori-test-ptvbzm4oc-maxim-shvachko-s-projects.vercel.app/specialist?module=body` |

## 50. Актуальный вердикт

**READY FOR MANUAL ACCEPTANCE TESTING**

Stale version теперь возвращает bounded HTTP `409` без retry loop, лишних
версий и зависших backend/locks. Полная обязательная API/browser матрица и
изоляция прошли. Работа остановлена перед Release Gate, promotion и Production.
