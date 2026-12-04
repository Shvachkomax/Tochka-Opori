# SEC-003 + A3/A5 — A5 Runtime Fix & Acceptance Gate

- Дата: `2026-11-27 09:13 MSK`
- Контрольный момент: `2026-11-27T06:13:05Z`
- Режим: **PROTECTED TEST PREVIEW / STOP-ON-FIRST-BLOCKING-DEFECT**
- Итог: **BLOCKED — A5 SUPPORT CANONICAL OWNER RESOLUTION**

## 1. Краткий итог

Исходный runtime defect устранён минимальным импортом канонического
`isMyPracticeServerEnabled`. Добавленный регрессионный тест воспроизвёл старый
`ReferenceError` на исходном SHA и прошёл после исправления. Локальные SEC-003,
FIX2, Runtime Isolation, Key Attestation, A3, A5, My Practice, Financial
Isolation и полный build прошли. Commit создан и отправлен обычным push только
в интеграционную ветку; Git auto-deploy не сработал.

Новый exact SHA опубликован один раз в защищённый Test Preview. Deployment
Protection и четыре runtime gates прошли. Первый реальный A5 Support write
больше не возвращает HTTP `500` и в runtime logs отсутствует прежний
`ReferenceError`, но операция остановлена HTTP `403` с сообщением
`Пациент не определён.`

Причина — несовместимость A5 authorization с канонической A3.8 owner identity:
DB trigger намеренно очищает `patient_assignments.public_code`, когда связь
содержит `owner_type/owner_id`, а `authorizeMedicalRecord` всё ещё требует
`resolved.publicCode` для Support. Это реальный второй интеграционный дефект,
а не недостаток облачной конфигурации. По stop-rule дальнейшие API и browser
E2E остановлены. Подмена связи legacy-строкой с одним `public_code` не
использовалась, потому что дала бы ложный PASS вне текущего runtime-контракта.

## 2. Target и исходная точка

| Поле | Значение |
| --- | --- |
| Repository | `Shvachkomax/Tochka-Opori` |
| Branch | `codex/sec-003-a3a5-integration` |
| Исходный SHA | `350d3c812038df9f08b7cd01c715d758b2624f8b` |
| Новый SHA | `23d96d39930977f58e1885be3269c1b9f5051ecd` |
| Parent нового commit | `350d3c812038df9f08b7cd01c715d758b2624f8b` |
| Vercel team | `team_jz62HvP7dHkV2B8RVFGPzRom` |
| Vercel project | `tochka-opori-test` / `prj_BSzyfSJjjrCTI0RieWuVxR8qh3el` |
| Environment | Preview |
| Supabase Test | `eehyehlhiyztciaezaus` |

Основная рабочая копия, Production, white-label projects, Supabase schema и
migration ledger не изменялись.

## 3. Первопричина и точный diff исправления

`lib/my-practice/workspace-handler.js` уже экспортировал каноническую функцию
`isMyPracticeServerEnabled`. В `api/specialist.js` функция использовалась в
ветках `getPatientDraftSummary`, `listMedicalEncounters` и
`saveMedicalEncounter`, но не импортировалась. Runtime поэтому падал до
авторизации и DB RPC.

Commit `23d96d39930977f58e1885be3269c1b9f5051ecd` содержит только:

| Файл | Изменение |
| --- | --- |
| `api/specialist.js` | добавлен существующий export в существующий import; семантика gate не менялась |
| `scripts/test-specialist-a5-runtime.mjs` | реальный route-level regression Support/Health и disabled-mode fail-closed |
| `scripts/test-medical-record.mjs` | positive/denied Support+Health, owner/org scope и append-only checks |
| `package.json` | добавлен `test:a5-runtime`, включён в `npm run build` |

Статистика commit: `4 files changed, 131 insertions(+), 3 deletions(-)`. Код
приложения, кроме одного import, зависимости, lockfile, миграции, env-файлы и
release reports в commit не включались.

## 4. Регрессионные и локальные проверки

### 4.1 RED → GREEN

Новый route-level тест был отдельно запущен против точного исходного SHA
`350d3c8…`. Он воспроизвёл `ReferenceError` в `api/specialist.js` и получил
HTTP `500` вместо ожидаемого authorization HTTP `401`. После добавления import
тот же тест прошёл для Support и Health; при выключенном My Practice server
mode обе ветки fail-closed с HTTP `404`.

### 4.2 Матрица

| Проверка | Результат |
| --- | --- |
| `test:a5-runtime` | PASS |
| `test:medical-record` | PASS |
| `test:patient-draft` | PASS |
| `test:sec-003` / `test:sec-003-fix2` | PASS / PASS |
| `test:preview-gate` | PASS, 51 checks |
| `test:key-attestation` | PASS, 19 checks |
| `test:release-config` | PASS |
| `test:a39` | PASS |
| `test:my-practice` | PASS |
| `test:practice-financial-mode` | PASS |
| полный `npm run build` | PASS |
| `node --check` изменённых JS/MJS | PASS |
| `git diff --check` | PASS |
| staged `gitleaks --redact=100` | PASS, leaks `0` |

Первый локальный build прошёл все тесты, но Vite получил sandbox `EPERM` при
записи `node_modules/.vite-temp` в sibling-worktree. Повторный запуск с
разрешённой локальной записью завершился exit `0`; это не дефект кода.

Локальные unit/handler tests доказали устранение undefined symbol и правила
самого A5 handler, но не покрыли реальное разрешение owner-scoped Support
assignment. Облачный E2E выявил этот оставшийся integration gap.

## 5. Commit, push и подавление auto-deploy

- remote ref до commit совпадал с исходным SHA;
- `vercel.json` сохранил
  `git.deploymentEnabled["codex/sec-003-a3a5-integration"] = false`;
- commit message: `fix: restore A5 specialist runtime feature gate`;
- push выполнен без `--force` только в
  `origin/codex/sec-003-a3a5-integration`;
- после push remote ref совпал с `23d96d3…`;
- до push у ветки было четыре ранее созданных Preview deployments;
- после push новых deployments было `0`;
- после ручной публикации появился ровно один deployment нового SHA;
- непредусмотренных deployments после него не обнаружено.

## 6. Effective branch configuration

Read-back без расшифровки показал десять exact branch-scoped Preview entries:

- `DEPLOYMENT_PURPOSE`;
- `EXPECTED_VERCEL_GIT_COMMIT_REF`;
- `EXPECTED_SUPABASE_SERVICE_ROLE_KEY_SHA256`;
- `SUPABASE_SERVICE_ROLE_KEY`;
- `MY_PRACTICE_REQUIRE_TEST_DB`;
- `MY_PRACTICE_SERVER_ENABLED`;
- `MY_PRACTICE_ALLOWED_SUPABASE_REF`;
- `VITE_ENABLE_MY_PRACTICE_PILOT`;
- `VITE_ENABLE_MY_PRACTICE_SERVER_UI`;
- `SITE_URL`.

`SITE_URL` не изменялся и продолжает указывать на ранее проверенный protected
origin `https://tochka-opori-test-nkq587ygi-maxim-shvachko-s-projects.vercel.app`.
`MY_PRACTICE_FINANCIAL_MODE` отсутствует. Общие Preview и Production variables,
Sensitive values, Deployment Protection и финансовые режимы не изменялись.

## 7. Новый protected Preview

Source подготовлен отдельным clean clone удалённой ветки:

- exact HEAD `23d96d3…`, parent `350d3c8…`, clean status;
- `.env.local`, `.vercel` и untracked reports отсутствовали;
- dry manifest: `626` файлов, `9,538,958` bytes;
- cloud build без `--prod`, `--prebuilt`, `--force`, env overrides, alias,
  promotion и custom domain.

| Поле | Значение |
| --- | --- |
| Deployment ID | `dpl_Dx2d58BuUbE129zSNMcuhUwGUfXw` |
| URL | `https://tochka-opori-test-787313kx2-maxim-shvachko-s-projects.vercel.app` |
| Inspector | `https://vercel.com/maxim-shvachko-s-projects/tochka-opori-test/Dx2d58BuUbE129zSNMcuhUwGUfXw` |
| State | `READY` |
| Target | Preview (`target=null`) |
| Source | manual CLI cloud build |
| Git ref | `codex/sec-003-a3a5-integration` |
| Git SHA | `23d96d39930977f58e1885be3269c1b9f5051ecd` |
| Aliases | `[]` |

Cloud build повторно прогнал полную test/build matrix и завершился успешно.
Unauthenticated root вернул HTTP `302` на Vercel SSO, authenticated root —
HTTP `200`. Production deployment, promotion и public production domains не
создавались.

## 8. Runtime gates

До создания пациентских фикстур выполнены только два безопасных probe:

| Gate | Результат |
| --- | --- |
| Runtime Isolation | PASS — exact project/purpose/ref/Test ref приняты runtime |
| Key Attestation | PASS — DB-backed handler прошёл fingerprint gate |
| Test DB binding | PASS — `getServicePricing` HTTP `200`, 7 Test rows |
| Financial Isolation | PASS — no-write probe HTTP `409`, `FINANCIAL_MODE_REQUIRED` |

`payments_disabled` и `test_credits` не активировались. Платные AI-вызовы,
voice/live подключения и реальные платежи: `0 / 0 / 0`.

## 9. Реальный A5 acceptance run

Run ID: `A5-ACCEPT-1795759156796`. Созданы только синтетические expert/org,
Support/Health owners, sessions и assignments. До первого A5 write успели
пройти:

| Проверка | Результат |
| --- | --- |
| specialist A/B login | HTTP `200` / `200` |
| specialist A/B `me` | HTTP `200` / `200` |
| Support client list | HTTP `200`, exact assignment найден |
| Health client list | HTTP `200`, exact assignment найден |
| A5 Support `saveMedicalEncounter` | **HTTP `403`, `Пациент не определён.`** |

Прежний HTTP `500` не воспроизвёлся. Runtime log query по deployment и symbol
`isMyPracticeServerEnabled` не нашёл ни одного error/fatal log. Запрос был
остановлен до `save_medical_encounter_version`; exact DB count для обоих новых
encounter IDs остался `0`.

### 9.1 Подтверждённая причина второго блокера

1. DB function `enforce_patient_assignment_identity` выполняет
   `NEW.public_code := NULL`, если заданы `owner_type` и `owner_id`.
2. Текущий `accept_specialist_invitation` передаёт для Support и legacy
   `public_code`, и canonical owner identity; trigger сохраняет только owner
   identity. Это ожидаемый A3.8 контракт.
3. `resolveAuthorizedSpecialistClient` корректно разрешает такой assignment и
   возвращает `ownerType/ownerId`, но `publicCode = null`.
4. `authorizeMedicalRecord` для Support всё равно требует
   `resolved.publicCode`, после чего только через него ищет owner в `sessions`.
5. Поэтому корректная каноническая Support-связь A3 не может открыть A5
   medical record или patient draft.

Проверка effective Test DB подтвердила: у синтетического Support assignment
были правильные `anonymous_case`/owner ID, активный статус, module и expert, но
`public_code = null` именно из-за активного canonical trigger.

### 9.2 Не выполнено после stop-rule

- A5 Health write и history;
- stale-write и полная 403 isolation matrix;
- Support/Health patient draft runtime;
- continuation, дневники и история нового SHA;
- приглашения и My Practice нового SHA;
- browser E2E четырёх кабинетов.

Эти сценарии были успешны на предыдущем SHA до исходного A5 blocker, но не
выдаются за повторно пройденные после нового commit.

## 10. Очистка

До cleanup подтверждено:

- новые `medical_encounter_versions`: `0`;
- новые `clinical_events`: `0`;
- новые `clinical_observations`: `0`.

Exact-ID транзакцией удалены только созданные mutable fixtures: две
организации, два специалиста, два membership, два assignment, четыре canonical
sessions, два Body clients/intakes, один seeded Body log и две specialist
sessions. Post-cleanup count по всем этим IDs — `0`.

`TRUNCATE`, DDL, broad owner-independent `DELETE`, schema или ledger changes не
выполнялись. Временный clean clone, cookie jars и файлы state/script `0600`
удалены. Ранее согласованные append-only остатки сохранены без изменения:

- `clinical_events`: `2`;
- `clinical_observations`: `4`;
- `medical_encounter_versions`: `0`.

## 11. Финальный control state

| Контроль | Результат |
| --- | --- |
| Supabase | `eehyehlhiyztciaezaus`, `ACTIVE_HEALTHY` |
| Migration ledger | local `50`, remote `50`, distinct `50`, pending `0` |
| Local/remote branch SHA | `23d96d39930977f58e1885be3269c1b9f5051ecd` |
| Branch env | `10`, exact Preview branch scope |
| Financial mode | unset |
| Deployment Protection | active (`302` unauthenticated / `200` authenticated) |
| New-SHA deployments | ровно `1`, ручной Preview |
| Unexpected auto-deployments | `0` |
| `.env.local` | ignored, untracked, mode `0600`, в source upload отсутствовал |
| Production / promotion / merge | не выполнялись |

## 12. Минимальное следующее действие владельца

Нужен отдельный разрешённый code-fix этап для canonical Support owner
resolution. Без изменения схемы или ослабления RBAC следует:

1. В `authorizeMedicalRecord` использовать уже авторизованные
   `resolved.ownerType/ownerId` для canonical Support assignment/access.
2. Legacy `public_code` lookup оставить только совместимым fallback для старых
   строк без canonical owner identity.
3. Не принимать owner ID из request body; источник остаётся проверенная
   relationship row.
4. Добавить route-level тесты с реальными owner-scoped Support assignment и
   access rows, созданными по действующему DB contract.
5. Повторить commit/push/protected Preview и начать acceptance с A5 Support и
   Health, затем выполнить оставшуюся API/browser matrix и cleanup.

До этого четыре ссылки не являются проверенными acceptance links. Release
Gate и Production должны оставаться закрыты.

## 13. Вердикт

**BLOCKED — A5 SUPPORT CANONICAL OWNER RESOLUTION**

Import defect устранён и доказан в новом protected runtime. Однако A5 Support
не совместим с канонической A3 owner identity, поэтому обязательный A5/API/
browser acceptance gate не завершён.
