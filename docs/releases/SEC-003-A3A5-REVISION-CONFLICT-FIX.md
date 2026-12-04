# SEC-003 + A3/A5 — Revision Conflict Migration & Acceptance

- Дата завершения: `2026-11-27 12:12 MSK`
- Режим: **PROTECTED TEST PREVIEW / SYNTHETIC DATA ONLY**
- Основной acceptance run: `SEC003-RCFIX-ACCEPT-1795768194585`
- Исходный SHA: `ea7e7bad614c1ee59ab2a56a3ece6f3d6b1148d8`
- Новый SHA: `af3aed969d1e705a18e7956982ab85f61d848dc8`
- Итог: **READY FOR MANUAL ACCEPTANCE TESTING**

## 1. Краткий итог

Блокер `A5 STALE VERSION RETRY LOOP` устранён одной forward-only Test
migration. Ожидаемый optimistic-lock conflict больше не использует retryable
SQLSTATE `40001`: обе business-conflict ветки RPC
`public.save_medical_encounter_version` теперь возвращают non-retryable
`PT409`. Узкий server handler преобразует `PT409` в тот же безопасный HTTP
`409` contract и временно сохраняет понимание legacy `40001`/`23505`.

Контрольный stale request через реальный PostgREST/API завершился HTTP `409` за
`4.236659 s` при client hard timeout `10 s`. Версия осталась единственной,
повторные транзакции отсутствовали, активных backend/locks после запроса —
`0/0`. В полной матрице Support и Health stale writes дополнительно вернули
HTTP `409` за `1701 ms` и `1190 ms`, версии сохранились как `[1,2]`.

Локальные регрессии, migration preflight, обычный commit/push, единственный
Test apply, RPC security checks, два защищённых current-SHA Preview, четыре
runtime gates, полный API/browser E2E, изоляция и cleanup завершены. Второй
Preview понадобился только для подхвата точечного branch-scoped `SITE_URL`;
оба deployments собраны из одного SHA. Production, promotion и merge не
выполнялись.

## 2. Точный target

| Поле | Подтверждённое значение |
| --- | --- |
| Repository | `Shvachkomax/Tochka-Opori` |
| Worktree | `/Users/macintosh/Documents/ChatGPT/Точка опоры-sec-003-a3a5-integration` |
| Branch | `codex/sec-003-a3a5-integration` |
| Parent | `ea7e7bad614c1ee59ab2a56a3ece6f3d6b1148d8` |
| Commit | `af3aed969d1e705a18e7956982ab85f61d848dc8` |
| Remote ref | `af3aed969d1e705a18e7956982ab85f61d848dc8` |
| Vercel team | `team_jz62HvP7dHkV2B8RVFGPzRom` |
| Vercel project | `tochka-opori-test` / `prj_BSzyfSJjjrCTI0RieWuVxR8qh3el` |
| Environment | Preview |
| Supabase | `eehyehlhiyztciaezaus` / `Tochka-Opori-Preview-Test` |
| Supabase state | `ACTIVE_HEALTHY`, PostgreSQL `17.6.1.155` |

Основная рабочая копия, Production, white-label projects, общие Preview
variables, Production variables и существующие secrets не изменялись.

## 3. Причина и границы исправления

Предыдущая A5 функция использовала пользовательский
`RAISE ... ERRCODE='40001'` для обычного конфликта `expected_version`.
`40001` означает serialization failure и считается retryable. В действующем
PostgREST `14.5` это привело к server-side retry loop: приложение не получало
ошибку RPC и не могло выполнить уже существующий mapping в HTTP `409`.

Исправление следует документированным контрактам:

- [Supabase KB — custom RPC error codes and infinite retries](https://supabase.com/kb/troubleshooting/high-cpu-and-infinite-transaction-retries-when-using-custom-error-codes-in-rpc-functions-77326b);
- [PostgREST error mapping](https://docs.postgrest.org/en/stable/references/errors.html): SQLSTATE семейства `PTxyz` возвращает HTTP `xyz`.

Глобальная замена `40001` не выполнялась. Истинные transient/concurrency
сценарии в clinical publication/outbox остались без изменений. Изменена только
A5 RPC `save_medical_encounter_version` и её узкий HTTP mapping.

## 4. Forward-only migration

Файл:

`supabase/migrations/20261127074341_a5_revision_conflict_pt409.sql`

SHA-256:

`0c7e400e426d4a140a46e05e9ac817c579165f58f0c38081a7e90c2aa336c1ac`

Migration содержит один `CREATE OR REPLACE FUNCTION` и не меняет таблицы,
данные, RLS или другие функции. Сохранены:

- 11-аргументная identity signature и return type `jsonb`;
- owner `postgres`;
- `SECURITY INVOKER`;
- пустой `search_path`;
- ACL только `postgres=X/postgres,service_role=X/postgres`;
- advisory transaction lock по encounter ID;
- scope/owner/module/organization checks;
- optimistic expected-version check;
- correction-reason guard;
- append-only insert и атомарность.

Изменены только две stale ветки:

```sql
raise sqlstate 'PT409' using message='Revision conflict';
```

Фактический remote catalog после apply:

| Свойство | Значение |
| --- | --- |
| OID | `28787` — сохранён |
| Owner | `postgres` |
| Result | `jsonb` |
| Security definer | `false` |
| `search_path` | empty |
| ACL | `postgres`, `service_role` execute only |
| `PT409` в definition | да |
| `40001` в definition | нет |

## 5. HTTP contract и совместимость

`lib/clinical/medical-record.js` сопоставляет `PT409` с HTTP `409` и
унифицированным сообщением:

`Запись уже изменена. Обновите карту перед сохранением.`

В response не попадают owner ID, RPC details или чужие данные. Legacy mapping
`40001`/`23505` сохранён для совместимости тестов и возможной короткой
переходной фазы; автоматический retry в приложении не добавлялся.

Предыдущие защищённые Test Preview до SHA `af3aed…` не знают `PT409` и на stale
write могут вернуть generic HTTP `503`, но не повторяют RPC, не создают версию
и не перезаписывают данные. Они исключены из acceptance targets. Positive
read/write contract не изменился. Текущий protected Preview опубликован сразу
после migration и является единственным acceptance target.

Если потребуется дальнейшая корректировка, rollback ledger/repair запрещён:
создаётся отдельная forward-only migration с новым `CREATE OR REPLACE
FUNCTION`, теми же signature/security/ACL/lock/append-only invariants и
non-retryable conflict code. Возврат к business `40001` недопустим.

## 6. Локальные тесты

Изолированная PGlite DB последовательно применила исходную A5 migration и
новую migration. Пройдены:

- Support и Health initial write/read;
- version `1`, затем следующая версия;
- stale write → SQLSTATE `PT409` / HTTP `409`;
- две конкурентные записи с одним `expected_version`: ровно одна success и
  одна rejected `PT409`;
- итоговое число версий без лишней строки;
- сохранность истории `[1,2,3,4,5]` в concurrent fixture;
- повторное чтение актуальной версии;
- scope, organization, module, author и revoked-access denials;
- generic error response без `details` чужого owner;
- canonical Support/Health path и legacy Support fallback без bypass;
- запрет update/delete append-only versions для `service_role`.

Полная регрессионная матрица:

| Проверка | Результат |
| --- | --- |
| SEC-003 и SEC-003-FIX2 | PASS |
| A3.8.1, A3.8.2, A3.9 | PASS |
| A5 runtime/canonical owner/medical record/patient draft | PASS |
| My Practice suites | PASS |
| Runtime Isolation | PASS, `51` checks |
| Key Attestation | PASS, `19` checks |
| Financial Isolation | PASS |
| Full `npm run build` / Vite | PASS |
| `node --check`, JSON, `git diff --check` | PASS |
| staged gitleaks / secret scan | PASS, leaks `0` |

## 7. Migration preflight

До Test apply подтверждены:

| Контроль | Результат |
| --- | --- |
| Project ref | exact `eehyehlhiyztciaezaus` |
| Project health | `ACTIVE_HEALTHY` |
| Исходный ledger | local/remote `50/50`, distinct `50`, pending `0` |
| A5 runaway backends / waiting locks | `0 / 0` |
| Granted advisory locks | `0` |
| Резервная копия | доступна, возраст менее `5 h`, RPO `<24 h` |
| Supabase status | blocking incidents отсутствовали |
| Supabase CLI | `2.109.1` |
| Migration checksum | зафиксирован до apply |
| Exact dry-run | предложена ровно `20261127074341` |

Migration не требует backfill и совместима с существующими rows: она меняет
только error code до insert. При любом exception transaction остаётся
атомарной, advisory xact lock освобождается автоматически.

## 8. Commit, push и Test apply

Commit:

- SHA: `af3aed969d1e705a18e7956982ab85f61d848dc8`;
- parent: `ea7e7bad614c1ee59ab2a56a3ece6f3d6b1148d8`;
- message: `fix(a5): stop retrying revision conflicts`;
- diff: `4 files changed, 54 insertions(+), 3 deletions(-)`.

| Файл | Статистика |
| --- | ---: |
| `lib/clinical/medical-record.js` | `+1 / -1` |
| `scripts/test-canonical-owner-a5.mjs` | `+1 / -1` |
| `scripts/test-medical-record.mjs` | `+24 / -1` |
| новая migration | `+28 / -0` |

Release reports, `.env.local`, `.vercel`, secrets и посторонние untracked
файлы в commit не вошли. `git.deploymentEnabled=false` сохранён. Обычный push
выполнен без force только в integration branch; `ls-remote` подтвердил exact
remote SHA. Git auto-deployment не появился.

Штатный apply применил ровно одну migration. Migration repair, ручное
редактирование ledger и повторный apply не выполнялись. После apply:

- local/remote ledger `51/51`;
- distinct remote versions `51`;
- pending `0`;
- last migration `20261127074341`;
- повторный dry-run: `Remote database is up to date`.

## 9. Первый current-SHA Protected Preview

| Поле | Значение |
| --- | --- |
| Deployment | `dpl_HpYFiGe1Div16g7FKK95CW5nmzkp` |
| URL | `https://tochka-opori-test-6c3s66js3-maxim-shvachko-s-projects.vercel.app` |
| Inspector | `https://vercel.com/maxim-shvachko-s-projects/tochka-opori-test/HpYFiGe1Div16g7FKK95CW5nmzkp` |
| State / target | `READY` / Preview (`target=null`) |
| Git ref / SHA | exact branch / `af3aed969d1e705a18e7956982ab85f61d848dc8` |
| Source / aliases | manual CLI cloud build / `[]` |

До patient operations прошли Runtime Isolation, Key Attestation, Test DB
binding и Financial Isolation. Pricing handler вернул HTTP `200` и `7` Test
rows; valid no-write payment probe вернул HTTP `409` с
`FINANCIAL_MODE_REQUIRED`.

## 10. Ограниченный stale-version runtime test

Контроль выполнялся после четырёх gates на реальном API handler. Клиентский
hard timeout был `10 s`; target response time — `<5 s`.

| Evidence | Результат |
| --- | --- |
| Initial Support A5 write | HTTP `200`, version `1` |
| Stale `expected_version=0` | HTTP `409` |
| Wall time | `4.236659 s` |
| Versions после stale | ровно `1` |
| Extra rows / side effects | `0` |
| Active/transaction A5 backends | `0` |
| Waiting locks | `0` |
| Granted advisory locks | `0` |
| Logs в exact window | `1` `Revision conflict`, `0` `40001` |

Клиентский timeout не сработал. Серверная операция завершилась; отдельная
cancellation или restart не требовались.

Полная E2E матрица дополнительно дала:

- Support v1/v2/stale: `200 / 200 / 409`, stale `1701 ms`, versions `[1,2]`;
- Health v1/v2/stale: `200 / 200 / 409`, stale `1190 ms`, versions `[1,2]`;
- Supabase logs `08:18–08:52Z`: ровно `3` ожидаемых `Revision conflict`,
  `0` occurrences `40001`;
- финально A5 backends/locks `0/0`.

Это доказывает bounded conflict response и отсутствие retry loop, а не только
наличие client-side timeout.

## 11. Полный API/browser E2E

Все данные синтетические. Paid AI, voice/live и реальные payments не
вызывались (`0 / 0 / 0`). Health diary использовал `run_ai:false`.

### 11.1 Support

- client token, start/save session — PASS;
- conversation pairs write/read — PASS;
- patient cabinet, history, check-in и practice write/read — PASS;
- continuation exchange/rotation — PASS;
- старый code после rotation — HTTP `401`, новый — HTTP `200`;
- patient B → patient A cabinet — HTTP `403`;
- cross-module token use — HTTP `403`.

### 11.2 Health

- atomic `bootstrap_health_intake` в exact Test DB — PASS;
- server credential rotation и continuation exchange — PASS;
- patient cabinet — HTTP `200`;
- diary write/list/browser render — PASS;
- синтетические `70.2 kg` и `4321` steps отображены;
- paid AI и voice не запускались.

### 11.3 A3 и изоляция

- specialist A login, invitation create/accept/list — PASS;
- canonical assignment — PASS;
- Support/Health client lists и overview — PASS;
- specialist B другой организации видел `0` клиентов A;
- specialist B → Support, Health и A5 пациента A — HTTP `403`;
- wrong organization и wrong module — deny;
- patient/specialist/organization/module boundaries не раскрыли чужие данные.

### 11.4 A5

- Support и Health v1/v2/stale matrix — PASS;
- repeat read/history — PASS;
- browser medical cards показали version `2` и историю;
- unauthorized owner/org/module access — deny;
- legacy bypass не использовался;
- append-only versions сохранены.

### 11.5 My Practice

- workspace v0 read → v1 save → repeat read — PASS;
- stale workspace revision — HTTP `409`;
- unauthorized organization — HTTP `400` без раскрытия данных;
- browser private server shell — PASS;
- financial mode остался unset;
- booking/payment mutation — fail-closed.

### 11.6 Browser flows

- Support patient: continuation entry, реальный cabinet, history, check-in,
  practice и specialist — PASS;
- Health patient: continuation entry, cabinet, diary и specialist — PASS;
- Support/Health specialist cabinets, patients и medical cards — PASS;
- accepted A3 invitation видна в specialist UI — PASS;
- privacy masking сработал для синтетической последовательности цифр.

Один неуспешный harness request отправил недопустимое
`helpfulness='helpful'` вместо contract value `helped` и получил constraint
`23514` / HTTP `500`. Строка не создалась. Исправленный payload дал HTTP `200`
и read PASS. Это ошибка тестового payload, не блокер revision-conflict fix;
server-side normalization этого поля остаётся отдельной quality-задачей.

## 12. SITE_URL и финальный Preview

После основного E2E обнаружено, что branch-scoped `SITE_URL` всё ещё указывал
на старый защищённый deployment SHA `350d3c…`. В рамках ранее утверждённого
двухэтапного плана изменена только exact branch Preview variable:

| Key | Scope | Новое значение |
| --- | --- | --- |
| `SITE_URL` | Preview + `codex/sec-003-a3a5-integration` | origin первого current-SHA Preview `6c3s66js3` |

Common Preview и Production env не менялись. Secrets не читались и не
ротировались. Read-back без decrypt подтвердил `10` branch entries,
`MY_PRACTICE_FINANCIAL_MODE` отсутствует.

Для подхвата `SITE_URL` выполнен один повторный cloud build того же SHA:

| Поле | Значение |
| --- | --- |
| Deployment | `dpl_98GpeXzWXtXshcpWMn22UdfCX9ev` |
| URL | `https://tochka-opori-test-ptvbzm4oc-maxim-shvachko-s-projects.vercel.app` |
| Inspector | `https://vercel.com/maxim-shvachko-s-projects/tochka-opori-test/98GpeXzWXtXshcpWMn22UdfCX9ev` |
| State / target | `READY` / Preview (`target=null`) |
| Git ref / SHA | exact branch / `af3aed969d1e705a18e7956982ab85f61d848dc8` |
| Source / aliases | manual CLI cloud build / `[]` |

Deployment list по exact SHA содержит ровно эти два ожидаемых manual Preview;
непредусмотренного Git auto-deploy нет. Финальный Preview повторно прошёл:

- unauthenticated `302` на Vercel SSO;
- authenticated root `200`;
- pricing DB gate HTTP `200`, `7` Test rows;
- no-write financial gate HTTP `409`, `FINANCIAL_MODE_REQUIRED`;
- exact ref/SHA, Test DB и Key Attestation;
- aliases `[]`, Production domain отсутствует.

Созданное на финальном Preview приглашение получило exact protected origin
первого current-SHA deployment `6c3s66js3`, а не старый SHA. Browser открыл
invite page, показал синтетического специалиста; real API accept вернул HTTP
`200`, а browser specialist cabinet после refresh показал `Принято`.
Invitation token, access tokens и codes в отчёт не включены.

## 13. Контролируемая очистка

Основной run удалил только exact mutable fixtures:

- `5` sessions, `5` wallets и `5` initial-credit usage ledger rows;
- continuation credentials, failure counters, check-ins и practices;
- Body client/intake/log;
- assignments, invitations и specialist sessions;
- My Practice workspace и default availability;
- expert B / organization B;
- expert A и organization A оставлены только как FK anchors для immutable A5
  versions и переведены в inactive state.

Сохранены неизбежные append-only/audit rows основного run:

| Объект | Новых строк | Назначение |
| --- | ---: | --- |
| `clinical_events` | `3` | Support/Health audit trail |
| `clinical_observations` | `8` | synthetic observations |
| `medical_encounter_versions` | `5` | critical v1 + Support v1/v2 + Health v1/v2 |

Глобальная дельта относительно предыдущего отчёта:

- `clinical_events`: `53 → 56`;
- `clinical_observations`: `36 → 44`;
- `medical_encounter_versions`: `1 → 6`.

Финальный `SITE_URL` smoke-run создал одну session/assignment/wallet,
`2` invitations, `1` specialist session и `7` default availability rows.
После evidence они удалены по exact IDs вместе с expert/org/membership и
initial-credit ledger row. Его post-cleanup mutable residue — `0`; новых
clinical events/observations/medical versions — `0`. Глобальные append-only
totals остались `56 / 44 / 6`.

Broad delete, TRUNCATE, DDL, migration repair и update/delete append-only rows
не выполнялись.

## 14. Финальный control state

| Контроль | Результат |
| --- | --- |
| Supabase | `ACTIVE_HEALTHY`, exact Test project |
| Migration ledger | local/remote `51/51`, distinct `51`, pending `0` |
| Last migration | `20261127074341` |
| A5 active/transaction backends | `0` |
| A5 waiting locks | `0` |
| Granted advisory locks | `0` |
| Local / remote branch SHA | `af3aed969d1e705a18e7956982ab85f61d848dc8` |
| Final deployment | exact SHA, `READY`, Preview, aliases `[]` |
| Deployment Protection | active (`302` unauth / `200` auth) |
| Runtime / Key / Test DB / Financial | PASS / PASS / PASS / PASS |
| Financial mode | unset |
| Paid AI / voice / real payments | `0 / 0 / 0` |
| Runtime error/fatal logs финального Preview | `0` |
| Production / promotion / merge | не выполнялись |

Рабочее дерево содержит только ранее существовавшие untracked release reports.
Tracked/staged changes после commit отсутствуют. Отчёты не коммитились.

## 15. Проверенные acceptance links

Все ссылки защищены Vercel Authentication и требуют разрешённый team login.
На финальном deployment каждая дала authenticated HTTP `200` и была визуально
проверена в Chrome; полный функциональный E2E выполнен на первом deployment
того же SHA, а изменившийся `SITE_URL` flow отдельно проверен на втором.

| Кабинет | Вход пациента | Вход специалиста |
| --- | --- | --- |
| Support | `https://tochka-opori-test-ptvbzm4oc-maxim-shvachko-s-projects.vercel.app/` | `https://tochka-opori-test-ptvbzm4oc-maxim-shvachko-s-projects.vercel.app/specialist?module=support` |
| Health | `https://tochka-opori-test-ptvbzm4oc-maxim-shvachko-s-projects.vercel.app/?module=body` | `https://tochka-opori-test-ptvbzm4oc-maxim-shvachko-s-projects.vercel.app/specialist?module=body` |

## 16. Остаточные риски

1. Старые Test Preview до `af3aed…` не отображают `PT409` как `409`; их stale
   path может вернуть generic `503`. Они не являются acceptance targets.
2. Invalid `helpfulness` из тестового harness сейчас достигает DB constraint и
   даёт `500`; корректный contract path прошёл. Улучшение input validation —
   отдельная неблокирующая задача.
3. После удаления предыдущих browser fixtures в Chrome оставался stale patient
   token; повторный UI click получил ожидаемое `Требуется авторизация`.
   Fresh API identity, основной fresh-context browser flow и accepted status
   прошли. Для ручной приёмки следует использовать чистый browser context.
4. Append-only synthetic audit rows нельзя очищать без нарушения политики; они
   перечислены выше и закреплены inactive FK anchors.

Ни один риск не ослабляет Runtime Isolation, Key Attestation, access isolation
или bounded stale-conflict contract текущего acceptance target.

## 17. Вердикт

**READY FOR MANUAL ACCEPTANCE TESTING**

A5 revision conflict теперь завершается ограниченным HTTP `409` без повторных
транзакций, лишних версий или зависших backend/locks. Обязательная API/browser
матрица пройдена, четыре защищённые ссылки проверены. Работа остановлена перед
Release Gate, promotion и Production.
