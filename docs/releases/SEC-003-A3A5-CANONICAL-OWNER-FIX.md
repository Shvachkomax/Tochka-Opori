# SEC-003 + A3/A5 — Canonical Owner Integration Fix

- Дата: `2026-11-27 10:18 MSK`
- Режим: **PROTECTED TEST PREVIEW / STOP-ON-BLOCKING-DEFECT**
- Run ID: `SEC003-CFIX-20261127-01`
- Итог: **BLOCKED — A5 STALE VERSION RETRY LOOP**

## 1. Краткий итог

Интеграция A5 с канонической owner-моделью SEC-003 исправлена без возврата
legacy bypass. Canonical Support relationship с `public_code = null` теперь
успешно проходит реальный runtime write/read медицинской карты. Health и
исторический Support fallback используют тот же единый серверный resolver;
поля владельца из request body не участвуют в авторизации.

Code-only commit `ea7e7bad614c1ee59ab2a56a3ece6f3d6b1148d8` создан поверх точного
утверждённого parent, прошёл локальную матрицу, отправлен обычным push только в
интеграционную ветку и один раз опубликован как защищённый Test Preview.
Runtime Isolation, Key Attestation, Test DB binding, Financial Isolation и
Deployment Protection прошли.

Acceptance нельзя завершить из-за отдельного runtime-дефекта stale-write:
`save_medical_encounter_version` использует retryable SQLSTATE `40001` для
обычного optimistic-lock conflict. PostgREST 14.5 повторяет такой RPC вместо
возврата ошибки приложению. Первый вызов завис более чем на две минуты; второй
контрольный вызов завершён клиентским `TimeoutError` через `45 005 ms`.
Supabase logs зафиксировали не менее `665` одинаковых `40001` ошибок в четырёх
backend sessions в наблюдавшемся окне `07:02:34.488Z–07:13:47.953Z`.
Ожидаемый HTTP `409` не получен.

Поскольку устранение требует замены функции отдельной миграцией и обновления
runtime error contract, schema в текущем этапе не менялась. Оставшаяся API и
browser матрица остановлена по stop-rule; Release Gate и Production закрыты.

## 2. Точный target

| Поле | Подтверждённое значение |
| --- | --- |
| Repository | `Shvachkomax/Tochka-Opori` |
| Worktree | `/Users/macintosh/Documents/ChatGPT/Точка опоры-sec-003-a3a5-integration` |
| Branch | `codex/sec-003-a3a5-integration` |
| Исходный SHA | `23d96d39930977f58e1885be3269c1b9f5051ecd` |
| Новый SHA | `ea7e7bad614c1ee59ab2a56a3ece6f3d6b1148d8` |
| Parent нового commit | `23d96d39930977f58e1885be3269c1b9f5051ecd` |
| Remote ref | `ea7e7bad614c1ee59ab2a56a3ece6f3d6b1148d8` |
| Vercel team | `team_jz62HvP7dHkV2B8RVFGPzRom` |
| Vercel project | `tochka-opori-test` / `prj_BSzyfSJjjrCTI0RieWuVxR8qh3el` |
| Environment | Preview |
| Supabase Test | `eehyehlhiyztciaezaus` / `Tochka-Opori-Preview-Test` |

Production, promotion, merge, white-label projects, основная рабочая копия,
общие Preview variables и Production variables не затрагивались.

## 3. Комплексный аудит A5

### 3.1 Доверенная связь

Единственным источником права доступа остаётся существующая строка
`patient_assignments` или `patient_access`, найденная по opaque `client_ref`.
До разрешения owner identity сервер проверяет:

1. формат `client_ref`;
2. активный статус связи;
3. точное совпадение специалиста;
4. точное совпадение организации, включая `NULL`-контекст;
5. точное совпадение модуля;
6. entitlement специалиста на модуль;
7. допустимый relationship/access role для расширенных данных.

Переданные клиентом `owner_type`, `owner_id` и `public_code` не используются
как доказательство доступа и не могут заменить relationship row.

### 3.2 Каноническая и историческая идентификация

Новый общий resolver реализует взаимоисключающие формы identity:

- canonical Support: `anonymous_case + owner_id`, `public_code = null`;
- canonical Health: `anonymous_profile + owner_id`, `public_code = null`;
- historical Support: только точный `public_code` из уже авторизованной
  relationship row, без owner fields;
- historical Health fallback отсутствует.

Mixed, partial, wrong-module и malformed identity отклоняются fail-closed.
Canonical owner используется напрямую. Исторический Support `public_code`
разрешается через server-side lookup в `sessions` только после полной проверки
самой связи. Backfill, восстановление `public_code` и альтернативная модель
авторизации не добавлялись.

### 3.3 Все затронутые A5/read paths

Единый owner resolution подключён не только к первому failing handler, но и к
реализованным клиническим путям:

- A5 medical encounter list/save;
- patient draft summary;
- Support и Health patient overview;
- Support professional analysis;
- clinical timeline;
- patient-reported medication read;
- Support medication context;
- связанные owner-scoped выборки сессий, дневников и истории.

Это устраняет общий класс отказов, где корректная canonical связь ошибочно
зависела от отсутствующего legacy `public_code`.

## 4. Точный code diff

Commit: `ea7e7bad614c1ee59ab2a56a3ece6f3d6b1148d8`

Message: `fix: authorize A5 through canonical patient ownership`

| Файл | Изменение | Статистика |
| --- | --- | ---: |
| `api/specialist.js` | подключён общий trusted resolver ко всем owner-scoped A5/read paths; сохранены org/module/role gates | `+75 / -102` |
| `lib/specialist/patient-owner.js` | новый canonical/legacy relationship identity resolver | `+113 / -0` |
| `scripts/test-canonical-owner-a5.mjs` | route-level RED→GREEN и positive/negative matrix | `+521 / -0` |
| `package.json` | добавлен `test:a5-owner`, включён в build | `+2 / -1` |

Итого: `4 files changed, 711 insertions(+), 103 deletions(-)`.

В commit не включены release reports, `.env.local`, `.vercel`, секреты,
миграции, зависимости, lockfile, Supabase data или посторонние изменения.

## 5. RED → GREEN и локальная регрессия

Новый route-level test на исходном SHA воспроизвёл исходный дефект:
корректная canonical Support assignment без `public_code` получила HTTP `403`.
После изменения тот же сценарий проходит, а серверный owner соответствует
owner из доверенной relationship row.

Локально прошли:

| Группа | Результат |
| --- | --- |
| `test:a5-owner` canonical Support/Health/legacy matrix | PASS |
| A5 runtime, medical record, patient draft | PASS |
| SEC-003 и SEC-003-FIX2 | PASS |
| Preview Runtime Isolation | PASS, `51` checks |
| Key Attestation | PASS, `19` checks |
| Release configuration | PASS |
| A3.8.1, A3.8.2, A3.9 | PASS |
| patient/specialist browser workflow contracts | PASS |
| clinical longitudinal и patient-reported medication | PASS |
| My Practice и Financial Isolation suites | PASS |
| specialist access и pilot isolation | PASS |
| полный `npm run build` | PASS |
| `node --check`, JSON, `git diff --check` | PASS |
| staged secret scan / gitleaks | PASS, leaks `0` |

Negative matrix покрывает постороннего специалиста, другого пациента, другую
организацию, cross-module, spoofed request owner fields, отсутствующую и
отозванную связь, mixed canonical/legacy identity, unauthenticated request и
попытку обхода через `public_code`. Локальные denied writes не создают версии.

## 6. Push и отсутствие auto-deploy

- `git.deploymentEnabled["codex/sec-003-a3a5-integration"] = false`
  сохранён;
- parent commit перед фиксацией совпал с утверждённым SHA;
- push выполнен без force только в новую интеграционную ветку;
- финальная read-only проверка `ls-remote` подтвердила exact remote SHA;
- после push непредусмотренный Git auto-deployment не появился;
- manual Preview опубликован ровно один раз из clean cloud source.

## 7. Protected Preview

| Поле | Значение |
| --- | --- |
| Deployment ID | `dpl_entjvd8M4nctwe5vzdTzLKZQEMVr` |
| URL | `https://tochka-opori-test-3rsl6e92b-maxim-shvachko-s-projects.vercel.app` |
| Inspector | `https://vercel.com/maxim-shvachko-s-projects/tochka-opori-test/entjvd8M4nctwe5vzdTzLKZQEMVr` |
| State | `READY` |
| Target | Preview (`target=null`) |
| Git ref | `codex/sec-003-a3a5-integration` |
| Git SHA | `ea7e7bad614c1ee59ab2a56a3ece6f3d6b1148d8` |
| Source | manual CLI cloud build |
| Aliases | `[]` |

Project остаётся `live=false`. SSO protection включена для
`all_except_custom_domains`: unauthenticated root возвращает `302`,
authenticated root — `200`. Public production domain, alias и custom domain
deployment не назначались.

Branch configuration осталось изолированной. `MY_PRACTICE_FINANCIAL_MODE`
unset; `payments_disabled` и `test_credits` не активировались.

## 8. Runtime gates

До patient operations повторно пройдены:

| Gate | Runtime evidence |
| --- | --- |
| Runtime Isolation | PASS — Test purpose/ref/project приняты runtime |
| Key Attestation | PASS — DB-backed handler прошёл fingerprint gate |
| Test DB binding | PASS — pricing HTTP `200`, `7` Test rows |
| Financial Isolation | PASS — no-write booking probe HTTP `409`, `FINANCIAL_MODE_REQUIRED` |
| Deployment Protection | PASS — `302` без auth / `200` с auth |

Платные AI-вызовы, voice/live подключения и реальные payments: `0 / 0 / 0`.

## 9. Реальный API E2E до блокера

Использовались только синтетические данные run
`SEC003-CFIX-20261127-01`.

### 9.1 Support

- client token, bootstrap и save через реальные handlers — PASS;
- conversation pairs write/read — PASS;
- daily check-in write/read — PASS;
- continuation exchange и rotation — PASS;
- старый код после rotation — HTTP `401`;
- новый код и patient cabinet — PASS;
- пациент B не открыл кабинет пациента A — HTTP `403`;
- Support token не открыл Health cabinet — HTTP `403`.

### 9.2 Health

- atomic Health bootstrap в exact Test DB — PASS;
- diary write через `/api/analyze` с `run_ai:false` и history read — PASS;
- onboarding и cabinet — PASS;
- continuation generate/exchange/rotation — PASS;
- старый код — HTTP `401`, новый — PASS;
- patient-reported medication write — PASS.

### 9.3 A3 и SITE_URL

- specialist A/B login и `me` — HTTP `200`;
- invitation create, validate и patient accept — HTTP `200`;
- invitation URL использовал настроенный branch `SITE_URL`:
  `https://tochka-opori-test-nkq587ygi-maxim-shvachko-s-projects.vercel.app`;
- origin совпал точно, защищённая цель с OIDC была доступна HTTP `200`;
- созданная Support assignment была canonical и имела
  `public_code = null`;
- Support/Health client lists специалиста A — PASS;
- специалист B не видел пациентов A — PASS.

`SITE_URL` не изменялся. Повторный deployment не требовался.

### 9.4 My Practice

- empty workspace v0 read — PASS;
- workspace save v1 и repeat read — PASS;
- workspace специалиста B остался отдельным empty v0 — PASS;
- invalid Origin — HTTP `403`;
- places/services list — HTTP `200 / 200`;
- financial mode остался unset; booking/payment mutation не выполнялась.

Два промежуточных HTTP `400` были ошибками тестового payload
(`workspace.scope`, затем недопустимое имя offer). Payload приведён к уже
существующему runtime contract; application code и configuration не менялись.

### 9.5 Canonical A5 positive path

- canonical Support assignment без `public_code` найден в `listClients`;
- `saveMedicalEncounter` создал version `1`, HTTP `200`;
- `listMedicalEncounters` повторно прочитал ту же запись, HTTP `200`;
- owner scope в DB — `anonymous_case` из trusted assignment;
- request owner/public-code поля не использовались;
- прежний HTTP `403 Пациент не определён` не воспроизвёлся.

Таким образом основной canonical-owner defect устранён в реальном runtime.

## 10. Новый блокирующий дефект stale-write

Следующий обязательный negative сценарий повторно отправил тот же
`encounter_id` с `expected_version = 0`. По API contract handler должен был
получить DB error и вернуть HTTP `409` без новой версии.

Фактически:

1. первый E2E request не завершился более двух минут и был остановлен;
2. повторный изолированный probe имел `AbortSignal.timeout(45000)` и завершился
   `TimeoutError` через `45 005 ms`;
3. HTTP response отсутствовал;
4. version count остался `1`, то есть побочного append-only write нет.

DB source показывает, что stale branch выполняет:

```text
raise exception 'Revision conflict' using errcode='40001'
```

`40001` обозначает retryable serialization failure. Supabase log evidence:

| Поле | Значение |
| --- | --- |
| Application | `PostgREST 14.5` |
| SQLSTATE | `40001` |
| Контекст | `save_medical_encounter_version`, строка `RAISE` |
| Ошибок | не менее `665` в зафиксированном окне |
| Backend processes / sessions | `4 / 4` |
| Query IDs | `1` |
| Первая / последняя ошибка | `07:02:34.488Z / 07:13:47.953Z` |

Это доказывает server-side retry loop, а не сетевой sandbox и не ошибку
canonical authorization. API mapping `40001 → 409` не достигается, потому что
PostgREST не возвращает RPC result приложению.

После завершения HTTP clients orphaned retry ещё появлялся в
`pg_stat_activity`. Для cleanup применены bounded cancellation windows только
к active PostgREST calls этой функции. Финальный контроль, повторённый после
20-секундного интервала:
`actual_rpc_backends = 0`, `active = 0`, `idle_aborted = 0`, waiting locks `0`,
granted advisory locks `0`. Это операционная остановка runaway-запроса, а не
PASS stale-version contract.

После подтверждения blocker не выполнялись:

- A5 Health write/read/stale;
- оставшаяся A5 401/403 isolation matrix на cloud runtime;
- patient drafts, timeline и overview после A5 write;
- browser invitation, Support patient, Health patient и два specialist flows;
- presentation of four acceptance links.

Работа остановлена до этих операций в соответствии с заданием.

## 11. Необходимый отдельный remediation

Текущий этап запрещает schema/migration changes. Для продолжения нужен
отдельно согласованный минимальный план:

1. добавить новую forward-only migration, заменяющую только функцию
   `save_medical_encounter_version`;
2. сохранить advisory lock, owner scope, append-only insert и optimistic
   version check без изменений;
3. заменить `40001` для ожидаемого revision conflict на согласованный
   non-retryable application conflict code, который PostgREST возвращает один
   раз; не использовать retryable transaction class;
4. обновить узкий API error mapping так, чтобы только этот contract давал
   HTTP `409` и текущий безопасный текст;
5. добавить настоящий PostgREST regression: stale request завершается HTTP
   `409` за ограниченное время, версия остаётся `1`, log retry count не растёт;
6. проверить две конкурентные записи, scope mismatch, confirmed amendment и
   append-only grants;
7. после отдельного commit/push опубликовать новый protected Test Preview и
   повторить четыре runtime gates, всю незавершённую API/browser матрицу и
   cleanup.

Изменение таблиц, backfill, owner model или access policy для исправления не
требуется.

## 12. Контролируемая очистка

Из exact run удалены owner-addressable mutable fixtures:

| Объект | Удалено |
| --- | ---: |
| sessions | 3 |
| specialist sessions | 7 |
| organizations | 2 |
| expert B | 1 |
| memberships | 2 |
| patient assignments / access | 3 / 0 |
| invitations | 1 |
| Body client / intake / daily log / onboarding | 1 / 1 / 1 / 1 |
| Support daily check-in | 1 |
| continuation credentials | 3 |
| My Practice workspace | 1 |
| unused test usage wallets / initial-credit ledger rows | 3 / 3 |

Оставшийся expert A нельзя удалить без нарушения FK неизменяемой A5 version;
он сохранён как synthetic referential anchor и переведён в
`is_active = false`. Его specialist sessions удалены, поэтому вход закрыт.

Post-cleanup count для перечисленных sessions, credentials, assignments,
invitations, memberships, organizations, wallets и workspaces — `0`.

### Обязательные остатки

Append-only/audit policy сохранена:

| Объект | Осталось от run | Причина |
| --- | ---: | --- |
| `clinical_events` | 2 | append-only Support check-in + Health diary |
| `clinical_observations` | 5 | 2 Support + 3 Health observations |
| `medical_encounter_versions` | 1 | successful canonical Support A5 version 1 |
| `patient_medication_orders` | 2 | parent строк неизменяемого audit history |
| `patient_medication_order_events` | 2 | append-only trigger |
| `patient_medication_reference_matches` | 2 | связанная reference provenance |

Два HMAC rate-limit counters с одной неудачей каждый совпадают с окном
rotation-negative tests, но не имеют owner FK. Они не удалялись по одному лишь
временному диапазону, чтобы не затронуть возможный чужой Test traffic.

Глобальная дельта этого run относительно baseline:

- `clinical_events`: `51 → 53`;
- `clinical_observations`: `31 → 36`;
- `medical_encounter_versions`: `0 → 1`.

Broad `DELETE`, `TRUNCATE`, DDL, update/delete append-only rows и изменение
migration ledger не выполнялись. Временные E2E/probe scripts удалены.
Runaway PostgREST request точечно отменён; финально A5 RPC backends и locks
отсутствуют.

## 13. Финальный control state

| Контроль | Результат |
| --- | --- |
| Supabase | `eehyehlhiyztciaezaus`, `ACTIVE_HEALTHY` |
| Migration ledger | local/remote `50/50`, distinct `50`, pending `0` |
| Local/remote branch SHA | `ea7e7bad614c1ee59ab2a56a3ece6f3d6b1148d8` |
| Deployment | exact SHA, `READY`, Preview, aliases `[]` |
| Deployment Protection | active SSO |
| Runtime/Key/Test DB/Financial gates | PASS / PASS / PASS / PASS |
| Financial mode | unset |
| Paid AI / voice / real payments | `0 / 0 / 0` |
| Production / promotion / merge | не выполнялись |

## 14. Acceptance links

Четыре ссылки не выдаются как проверенные acceptance links: обязательный
browser E2E остановлен на stale-write blocker. Generated Preview и настроенный
`SITE_URL` перечислены только как технические Test targets, а не как
доказательство manual acceptance readiness.

## 15. Финальный вердикт

**BLOCKED — A5 STALE VERSION RETRY LOOP**

Canonical owner integration fix доказан локально и реальным protected Preview
Support write/read. Manual acceptance остаётся закрыт, пока отдельная
forward-only migration не устранит PostgREST retry loop для ожидаемого stale
conflict и не будет завершена оставшаяся API/browser матрица.
