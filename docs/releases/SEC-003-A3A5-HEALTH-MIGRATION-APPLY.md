# SEC-003 + A3/A5 — Health Migration Apply

Дата проверки и применения: 2026-11-25

Рабочая копия: `Точка опоры-sec-003-a3a5-integration`

Ветка: `codex/sec-003-a3a5-integration`
Разрешённый Supabase Test project ref: `eehyehlhiyztciaezaus`

## 1. Итог

**READY FOR A3/A5 INTEGRATION TESTING**

Единственная pending Health migration применена один раз штатным механизмом
Supabase migrations к точному Test project. После применения remote ledger
содержит 50 уникальных версий, local/remote history совпадает, повторный dry-run
не предлагает изменений. RPC установлен с ожидаемой сигнатурой, `SECURITY
INVOKER`, пустым `search_path` и effective EXECUTE только у `service_role`.

Production, Git remote, Vercel, PITR, payment mode и пользовательские записи в
рамках этапа не изменялись. Runtime RPC с тестовыми или пользовательскими
данными не вызывался: это граница следующего, отдельно контролируемого этапа.

## 2. Контроль перед изменениями

| Проверка | Результат |
| --- | --- |
| Ветка | `codex/sec-003-a3a5-integration` — PASS |
| Исходный HEAD | `2f05e9f282c51e50b15aac9c3197164eb3a21f6f` — PASS |
| Рабочее дерево до staging | Только утверждённый пакет интеграции; посторонних путей не обнаружено |
| Provenance manifest | SHA-256 `cb0f440ddce53e0273d81222e9cd7b877fb98af12ebbcce471ea034d3bc52b39` — PASS |
| Пять deferred/Production artifacts | Сохранены с ранее утверждёнными SHA-256 — PASS |
| Health migration | SHA-256 `f94f1701333fb384aa0fed67e157bdaae0eb91a618ae6b4299cbb569c05b756d` — PASS |
| Target | `eehyehlhiyztciaezaus`, `Tochka-Opori-Preview-Test`, `eu-west-1`, `ACTIVE_HEALTHY` — PASS |
| Production exclusion | Production ref не использовался ни в CLI, ни в SQL-проверках — PASS |
| CLI | Официальная arm64-сборка Supabase CLI `2.109.1`, временный локальный binary — PASS |
| Remote history до apply | 49 local/remote совпадений, одна local-only Health migration — PASS |
| Exact dry-run до apply | Предложен только `20261123223548_sec_003_health_bootstrap.sql` — PASS |
| DB activity gate | Не было ungranted locks, длинных блокирующих запросов или recovery mode — PASS |

Проверка команд выполнялась с pinned CLI v2.109.1. Это осознанно: CLI v3
изменил local-development defaults, тогда как write-путь был заранее проверен на
v2. Команда и флаг `db push --dry-run` соответствуют официальной документации:

- <https://supabase.com/docs/reference/cli/supabase-db-push>
- <https://supabase.com/changelog/supabase-cli-v3>

## 3. Backup, RPO и service disruption

- В Dashboard точного Test-проекта подтверждена последняя успешная physical
  backup: **2026-11-25 02:54:08 UTC**; предыдущие ежедневные копии доступны.
- Владелец проекта явно принял RPO до 24 часов исключительно для этого Test
  project.
- PITR не подключался и не изменялся.
- В Dashboard доступен restore flow, но восстановление не запускалось.
- На странице статуса Supabase сохранялся общий Monitoring incident по
  деградации API, начавшийся 13 ноября; компоненты `eu-west-1` были operational.
  Точный Test project оставался `ACTIVE_HEALTHY`, CLI и прямые read-only catalog
  checks работали: блокирующего service disruption не выявлено.
- Dashboard также продолжал показывать организационное предупреждение о риске
  service disruption из-за billing state. Финансовые действия не выполнялись;
  фактическая доступность Test была подтверждена непосредственно перед write.

Официальная статус-страница: <https://status.supabase.com/>.

## 4. Локальный Git commit

Проверенный пакет интеграции и нормализации migration stream зафиксирован одним
локальным commit до изменения Supabase:

| Поле | Значение |
| --- | --- |
| Parent | `2f05e9f282c51e50b15aac9c3197164eb3a21f6f` |
| Новый SHA | `a2e67431d7c0f31ca45e9e172fc95ac3e4ae6cea` |
| Message | `fix(security): integrate SEC-003 with A3/A5 migration stream` |
| Статистика | 57 files changed, 6907 insertions, 598 deletions |

Staging выполнялся явным allowlist, без `git add -A` и без `git add .`.
Staged secret scan не нашёл ключей, секретов или медицинских данных.
`qwen-r234b-preaudit.md` не был staged и не вошёл в commit. Известные восемь
`git diff --cached --check` предупреждений относились только к намеренным
Markdown hard line breaks; иных предупреждений не было.

Commit не опубликован: push, merge и PR не выполнялись. Основная рабочая копия
не изменялась. Настоящий post-apply отчёт создан после commit и намеренно остаётся
локальным untracked-файлом, чтобы не создавать второй неразрешённый commit.

## 5. Применение migration

До write были повторно проверены точные branch, commit, чистое рабочее дерево,
Test project ref и SHA-256 migration. Интерактивное подтверждение CLI показывало
ровно один файл:

`20261123223548_sec_003_health_bootstrap.sql`

CLI сообщил:

- `Applying migration 20261123223548_sec_003_health_bootstrap.sql...`;
- `Finished supabase db push.`;
- exit code `0`.

Дополнительные migrations, roles, seed, Vault, migration repair или ручное
редактирование ledger не запускались. Автоматического повторного apply не было.

### Зафиксированное предупреждение CLI

После применения CLI не смог записать локальный pg-delta catalog cache из-за
отсутствующего временного CA-файла `pgdelta-target-ca.crt`. Это предупреждение
появилось после выполнения migration и не было принято на веру как успех:
результат отдельно подтверждён через Supabase catalog API, read-only SQL,
`migration list` и второй `db push --dry-run`. Повторный write не выполнялся.

## 6. Post-apply ledger и dry-run

| Инвариант | Фактический результат |
| --- | --- |
| Всего ledger rows | 50 |
| Distinct versions | 50 |
| Duplicate versions | 0 |
| `20261123223548 / sec_003_health_bootstrap` | Ровно 1 row |
| CLI local/remote history | 50/50, все версии совпадают |
| Pending migrations | 0 |
| Post-apply dry-run | `Remote database is up to date.` |
| Project health | `ACTIVE_HEALTHY` |
| Ungranted locks после apply | 0 |

Следовательно, pg-delta cache warning не отражает частичное применение или
расхождение ledger: schema и migration history согласованы.

## 7. Проверка установленного Health RPC

В `pg_proc` существует ровно один overload:

`public.bootstrap_health_intake(text, uuid, text, text, text, jsonb, numeric, text, text, text, text, text, jsonb)`

Возвращаемый тип:

`TABLE(session_id text, anonymous_owner_id uuid, intake_id uuid, wallet_id uuid, access_token_hash text)`

| Свойство | Результат |
| --- | --- |
| `SECURITY INVOKER` | PASS |
| `search_path=''` | PASS |
| Effective EXECUTE у `PUBLIC` | Нет — PASS |
| Effective EXECUTE у `anon` | Нет — PASS |
| Effective EXECUTE у `authenticated` | Нет — PASS |
| Effective EXECUTE у `service_role` | Да — PASS |
| Внутренний exception handler | Отсутствует — PASS |
| `UPDATE` / `DELETE` существующих rows | Отсутствуют — PASS |
| `ON CONFLICT` / unsafe upsert | Отсутствует — PASS |

Все шесть runtime-зависимостей существуют:

- `public.sessions`;
- `public.body_clients`;
- `public.body_intake_forms`;
- `public.continuation_credentials`;
- `public.usage_wallets`;
- `public.usage_ledger`.

Все пять ранее проверенных unique guards присутствуют, включая уникальность
session ID, body client, continuation lookup/owner и owner/module wallet.

`public.ensure_usage_wallet(text,uuid,text)` повторно подтверждён как один
`SECURITY INVOKER` RPC с пустым `search_path`, effective EXECUTE только у
`service_role` и transaction-scoped advisory lock. Его определение не зависит
от `practice_bookings`, payment mode или payment RPC.

RPC создаёт session, canonical owner, intake, continuation credential и wallet
в одном PostgreSQL statement. Исключения не перехватываются, поэтому ошибка
любой вставки или wallet helper откатывает statement целиком. Применение самой
migration функцию не вызвало.

## 8. Сохранность данных и финансовая изоляция

Migration на верхнем уровне содержит только `CREATE OR REPLACE FUNCTION`, exact
`REVOKE`, exact `GRANT` и `COMMENT`. Runtime `INSERT` находятся только внутри
тела функции. Поскольку RPC на apply-этапе не вызывался, применение не читало и
не меняло медицинские записи, canonical owners, credentials, wallets или иные
пользовательские rows.

Финансовые инварианты после apply:

- migrations с payment mode / `payments_disabled` в ledger: **0**;
- deferred `20261122125416_my_practice_payment_modes.sql` сохранён вне active
  stream и не предлагался CLI;
- `request_practice_booking_without_payment` и
  `cancel_practice_booking_request` в Test отсутствуют;
- исторические `reserve_practice_booking` и credit RPC остаются в схеме, но
  текущий application handler не использует базовый RPC как fallback;
- для Test отсутствие `MY_PRACTICE_FINANCIAL_MODE` даёт
  `FINANCIAL_MODE_REQUIRED` до mutation RPC;
- переход на `test_credits` не выполняется автоматически;
- Health wallet остаётся usage wallet и не активирует booking payments.

Удалённые Vercel env не менялись и в этом DB-only этапе не переаттестовывались.
До отдельного product/schema этапа financial mode для интеграционных тестов
должен оставаться unset; `payments_disabled` не активирован.

## 9. Отклонения и остаточные риски

1. **CLI pg-delta cache warning.** Не повлиял на schema/ledger, что подтверждено
   четырьмя независимыми post-apply проверками. Повторять migration нельзя.
2. **Daily backup, RPO до 24 часов.** PITR отсутствует по явному решению
   владельца. Restore может откатить несвязанные Test-изменения после snapshot.
3. **Supabase Monitoring и billing warning.** Текущая Test БД доступна, но перед
   длительным E2E окном следует снова проверить статус и project health.
4. **RPC установлен, но ещё не вызван.** Catalog/ACL/atomicity подтверждены;
   фактическая runtime-приёмка требует только синтетических данных на следующем
   этапе.
5. **PostgREST schema cache.** Возможный первый `PGRST202` не является основанием
   для повторного apply. Сначала проверить catalog; cache reload требует
   отдельного контролируемого действия.
6. **Старые booking RPC физически существуют.** Application path остаётся
   fail-closed, но это должно снова проверяться в A3 regression suite.

## 10. Следующий этап: A3/A5 integration testing

Разрешён следующий этап с исключительно синтетическими Test-записями:

1. новый Health bootstrap и проверка полной session/owner/intake/credential/wallet
   цепочки;
2. коллизия session/lookup и параллельный bootstrap со start barrier;
3. принудительная ошибка wallet/ledger с подтверждением полного rollback;
4. восстановление современной Health-сессии и continuation exchange;
5. отрицательные cross-patient и cross-module сценарии;
6. Support/Health cabinets, дневник, голос, polling и specialist link;
7. A3 кабинеты/booking fail-closed и A5 encounter/grant regressions;
8. прямой вызов RPC от `anon` и `authenticated` с ожидаемым permission denied.

Автоматический destructive cleanup или rollback не допускается. При ошибке
нужно остановиться, зафиксировать фактические schema/ledger/aggregate invariants
и подготовить отдельную forward-only correction. Restore из physical backup —
только по новому явному разрешению; migration repair и ручная правка ledger
запрещены.

## 11. Подтверждение границ этапа

- Production не использовался.
- Push, merge, PR и deployment не выполнялись.
- Supabase migration применена только к `eehyehlhiyztciaezaus`.
- PITR не подключался.
- Vercel env и Supabase secrets не менялись и не выводились.
- Реальные пациентские данные не читались и не создавались.
- `qwen-r234b-preaudit.md` не изменялся и не вошёл в commit.
- Основная рабочая копия не изменялась.

**Финальный вердикт: READY FOR A3/A5 INTEGRATION TESTING.**
