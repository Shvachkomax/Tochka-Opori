# SEC-003 + A3/A5 — Integration Testing

- Дата: 2026-11-25
- Режим: **INTEGRATION TESTING / NO PRODUCT CHANGES**
- Worktree: `/Users/macintosh/Documents/ChatGPT/Точка опоры-sec-003-a3a5-integration`
- Ветка: `codex/sec-003-a3a5-integration`
- HEAD: `a2e67431d7c0f31ca45e9e172fc95ac3e4ae6cea`
- Supabase Test: `eehyehlhiyztciaezaus` (`Tochka-Opori-Preview-Test`)
- Production `blwogrdezfhprdpdnxtn`: **не использовался**
- Test run ID: `SEC003-A3A5-IT-20261125-1795618730723`
- Итог: **BLOCKED — INTEGRATION TESTING**

## 1. Краткий итог

Подтверждены локальные SEC-003, A3, A5, My Practice, межмодульные,
межорганизационные и финансовые регрессии. Полный build прошёл. На фактической
Test-схеме подтверждены:

- 50 уникальных migration versions, pending migrations отсутствуют;
- один Health bootstrap RPC с точной сигнатурой, `SECURITY INVOKER`, пустым
  `search_path` и EXECUTE только у `service_role`;
- атомарная цепочка Health `session → client → intake → credential → wallet →
  ledger`;
- rollback при unique conflict без частичных строк;
- запрет прямого Health bootstrap для `anon` и `authenticated`;
- A3 Health-связь пациент–специалист, module/owner isolation, точный и
  идемпотентный revoke;
- A5 append-only encounter, отказ подмены owner scope и запрет прямых
  `UPDATE`/`DELETE`;
- после всех runtime-проверок синтетических строк не осталось.

Финальный verdict остаётся блокирующим, потому что отдельный integration
worktree не содержит `.env.local` с Test service credential,
`CONTINUATION_SECRET_PEPPER` и client signing secret. Поэтому текущий HEAD не
был запущен как полный локальный API runtime против Test. Критические
end-to-end сценарии Support/Health continuation exchange, кабинета, истории и
дневника через реальные server handlers остались **BLOCKED**, а не были
выданы за PASS по mocks. Preview не публиковался и существующий deployment не
использовался как замена проверки текущего HEAD.

## 2. Исходное состояние Git

| Контроль | Результат |
| --- | --- |
| Worktree | PASS — точный отдельный integration worktree |
| Branch | PASS — `codex/sec-003-a3a5-integration` |
| HEAD | PASS — `a2e67431d7c0f31ca45e9e172fc95ac3e4ae6cea` |
| Parent | PASS — `2f05e9f282c51e50b15aac9c3197164eb3a21f6f` |
| Staged / tracked diff | PASS — отсутствовали |
| Untracked до тестов | Ожидаемый `SEC-003-A3A5-HEALTH-MIGRATION-APPLY.md` |
| `qwen-r234b-preaudit.md` | PASS — не изменён |
| Основная рабочая копия | Не изменялась |

## 3. Проверенное окружение

| Компонент | Результат |
| --- | --- |
| Node.js | `v22.22.3` |
| npm | `10.9.8` |
| Supabase CLI | `2.109.1`; запуск с отдельным временным XDG config |
| Test project | `ACTIVE_HEALTHY`, `eu-west-1`, PostgreSQL `17.6.1.155` |
| Production exclusion | PASS — ref не использовался в SQL, API или browser tests |
| Runtime isolation | PASS — 51 checks, 0 Supabase clients на blocked paths |
| Key attestation | PASS — 19 checks, mocked network |
| Supabase global status | Общий API incident остаётся `Monitoring`; exact Test project доступен |
| Health advisors | PASS — 0 lints |

Changelog Supabase проверен перед тестами. Локальная CLI остаётся на v2.109.1;
актуальная CLI v3 имеет local-first defaults, поэтому никакие write-команды CLI
в этом этапе не выполнялись.

Security advisors не показали новый access bypass, но сохранили два известных
сигнала: `rls_enabled_no_policy` INFO для server-only/закрытых таблиц и
`extension_in_public` WARN для `btree_gist`. Performance advisors: один WARN
`auth_rls_initplan` для policy `usage_reservations_service_role_only` и INFO по
индексам/connection strategy. Исправления схемы не входили в этот этап.

## 4. Повторный контроль Supabase

| Проверка | Статус | Фактический результат |
| --- | --- | --- |
| Точный target | PASS | `eehyehlhiyztciaezaus`, `ACTIVE_HEALTHY` |
| Migration ledger | PASS | 50 rows, 50 distinct versions, duplicates 0 |
| Health migration | PASS | одна row `20261123223548 / sec_003_health_bootstrap` |
| Pending migrations | PASS | 0; active local SQL files — 50 |
| Health RPC overloads | PASS | ровно 1 |
| Signature / result | PASS | точная 13-argument signature и ожидаемый TABLE result |
| Security | PASS | INVOKER; `search_path=''` |
| Effective ACL | PASS | PUBLIC/anon/authenticated false; service_role true |
| Dependencies | PASS | все 6 tables присутствуют |
| Unique guards | PASS | все 5 ожидаемых unique indexes присутствуют |
| Booking mode RPC | PASS | request/cancel without payment отсутствуют |
| Locks / recovery | PASS | ungranted locks 0; `pg_is_in_recovery=false` |

Полный формальный schema fingerprint предыдущего этапа не был сохранён как
машиночитаемый baseline, поэтому утверждение «никаких иных DDL вне ledger»
невозможно доказать только текущим snapshot. Все зафиксированные в apply-отчёте
SEC-003/A3/A5 catalog invariants совпали; необъяснимого расхождения не найдено.

## 5. Support — функциональная матрица

| Сценарий | Статус | Доказательство / ограничение |
| --- | --- | --- |
| Новая анонимная сессия | PASS (local) / BLOCKED (runtime) | SEC-003 handler tests PASS; полный Test API runtime не запущен |
| Вход в кабинет пациента | PASS (local) / BLOCKED (runtime) | UI/state tests PASS; реальный current-HEAD API flow не выполнен |
| Восстановление сессии | PASS (local) / BLOCKED (runtime) | session/token pair — 55 PASS; live continuation exchange не выполнен |
| Continuation credential / rotation | PASS (local) / BLOCKED (runtime) | binding, invalid/reuse/rotation contracts PASS; нет Test pepper/service credential |
| История разговоров | PASS (source/local) / BLOCKED (runtime) | route possession checks PASS; live save/read не выполнен |
| Дневник состояния | PASS (source/local) / BLOCKED (runtime) | access-token и module binding PASS; live API save/read не выполнен |
| Own vs foreign data | PASS (local policy) / BLOCKED (full API) | owner/module policy tests PASS; полный server-handler matrix не выполнен |
| Связь со специалистом | PASS (local + Test DB partial) | A3 RPC relation/revoke проверены на Test; Support UI runtime не выполнен |
| Legacy bypass | PASS | session ID alone недостаточен; SEC-003 tests PASS |

## 6. Health — функциональная матрица

| Сценарий | Статус | Фактический результат |
| --- | --- | --- |
| Новый bootstrap через RPC | PASS (Test DB) | receipt привязан к session/owner/token hash |
| Полная атомарная цепочка | PASS (Test DB) | 1 session, client, intake, credential, wallet и ledger |
| Controlled unique conflict | PASS (Test DB) | `23505`, partial rows 0 |
| Rollback/cleanup | PASS (Test DB) | remaining rows 0 |
| Принудительная wallet/ledger ошибка | PASS (mock) / NOT TESTED (Test DB) | FIX2 обрабатывает `XX001`; безопасная live fault injection без schema mutation не выполнялась |
| Прямой вызов anon/authenticated | PASS (Test DB) | оба получили `42501 permission denied`; side effects 0 |
| Восстановление и continuation exchange | PASS (local) / BLOCKED (runtime) | live handler требует отсутствующие local secrets |
| Кабинет, дневники, история | PASS (local/browser mocks) / BLOCKED (runtime) | UI/auth/idempotency suites PASS; реальный current-HEAD API flow не выполнен |
| Patient isolation | PASS (local + Test DB partial) | A3/A5 negative owner tests PASS |
| Отсутствие legacy fallback | PASS | source contracts и SEC-003 regression PASS |

## 7. A3 — кабинет пациента

| Проверка | Статус | Результат |
| --- | --- | --- |
| Разделы Support/Health и routing | PASS | unit + browser mock suites |
| Состояние после повторного входа | PASS (local) | atomic session pair и tour/storage scope |
| Сведения о специалисте | PASS (local + Test DB relation) | module-scoped link создан и отозван |
| Опубликованные услуги | PASS (local) | My Practice catalog/module filters |
| История записей | PASS (local) | paired owners и preserved bookings |
| Owner/patient ID substitution | PASS | foreign owner revoke 0; policy tests deny substitution |
| Cross-module isolation | PASS | Test A3 body link создал 0 Support rows; local intent/module tests PASS |
| Booking mutations | PASS (fail-closed local) / BLOCKED (runtime) | финансовый mode не активирован; live handler не запущен |

Test DB A3 runtime внутри откатываемой транзакции: body link создан; Support
cross-module rows `0`; foreign-owner revoke `0`; exact revoke `1`; повторный
revoke идемпотентен; после rollback rows `0`.

## 8. A5 — медицинская карта

| Проверка | Статус | Результат |
| --- | --- | --- |
| Карта, обращения, жалобы и анамнез | PASS (local UI + Test DB storage) | поля и immutable version подтверждены |
| Терапия и сведения о препаратах | PASS (local) | patient-reported / clinician-ordered rights проверены |
| История версий | PASS (Test DB) | version 1; direct UPDATE/DELETE denied |
| Период и источники draft summary | PASS (local) | 7/30/90/all, provenance, incomplete coverage |
| Принадлежность пациенту | PASS | forged owner scope получил `42501` |
| Уполномоченный специалист | PASS (local policy + Test DB save) | access role/module/org tests PASS |
| Чужая карта / revoked grant | PASS (local) | medical-record suite PASS |
| Cross-module / cross-org | PASS (local) | scope isolation PASS |
| Полный browser→API→Test DB flow | BLOCKED | нет local Test runtime credentials |

На Test DB: сохранена одна synthetic confirmed version, подмена owner scope
отклонена, прямые UPDATE/DELETE запрещены, после rollback rows `0`.

**NOT IMPLEMENTED:** отдельное действие сохранения сформированной черновой
сводки как новой immutable записи карты; электронный рецепт/электронная подпись.
Текущая реализация явно не обещает эти функции.

## 9. Кабинет специалиста «Моя практика»

| Сценарий | Статус | Доказательство |
| --- | --- | --- |
| Авторизация и server-derived identity | PASS | expert-code auth, membership tests |
| Единая архитектура Support/Health | PASS | A3.9 unit + browser |
| Список пациентов | PASS (local) | all-directions/module filters |
| Клиники и права | PASS (local) | RBAC, cross-clinic conflicts |
| Редактирование мест/услуг | PASS (local/browser mock) | persistence/CAS/UI checks |
| Расписание | PASS (local/browser mock) | 7 days, exceptions, reset |
| Повторный вход | PASS (browser mock) | scope/state preserved |
| Права к карте | PASS (local + A5 Test DB partial) | grants, revoked access, owner scope |
| Чужой специалист / организация | PASS (local) | three-org and specialist policy matrices |
| Полный server handlers → Test DB E2E | BLOCKED | integration worktree не имеет service credential |

## 10. Матрица безопасности доступа

| Actor / сценарий | Support | Health | Итог |
| --- | --- | --- | --- |
| Patient A → own data | PASS local / BLOCKED runtime | PASS partial Test DB / BLOCKED full API | possession/scope contracts подтверждены |
| Patient B → Patient A | PASS local | PASS local + A3/A5 negative DB | чужой owner отклонён |
| Authorized specialist | PASS local | PASS local + Test DB partial | link и A5 save подтверждены |
| Unauthorized specialist | PASS local | PASS local + negative DB | membership alone/forged owner недостаточны |
| Cross-organization | PASS local | PASS local | explicit org scope required |
| Cross-module | PASS local | PASS local + Test DB | Test body link не создал Support rows |
| Anonymous | PASS | PASS Test DB | Health protected RPC denied |
| Invalid credentials | PASS local | PASS local | generic denial/fail-closed |
| Credential reuse/rotation | PASS local | PASS local | live exchange BLOCKED |
| Direct protected RPC external roles | PASS catalog | PASS Test DB | anon/authenticated denied |
| Service secret in client bundle | PASS | PASS | source scan/build secret scan: 0 matches |

## 11. Финансовая изоляция

- `payments_disabled` не активирован.
- В Test отсутствуют `request_practice_booking_without_payment` и
  `cancel_practice_booking_request`.
- Deferred migration не находится в active stream и отсутствует в ledger.
- Local financial-mode tests подтверждают: `test_credits` только explicit
  opt-in, Production default disabled, real payments blocked.
- Fallback на base `reserve_practice_booking` и неявный переход на
  `test_credits` не обнаружены.
- Health usage wallet не изменяет booking mode.
- Runtime booking mutation через current-HEAD local API осталась **BLOCKED** из-за
  отсутствия Test runtime credentials.

**NOT IMPLEMENTED / DEFERRED:** unpaid `requested` booking и последующее
подтверждение специалистом.

## 12. Регрессионные проверки

Число ниже — только счётчик, который печатает сам скрипт. `suite` означает,
что скрипт завершил внутренние assertions, но не публикует их количество.

| Команда | Количество | Результат |
| --- | ---: | --- |
| `npm run test:sec-003` | suite | PASS |
| `npm run test:sec-003-fix2` | suite | PASS |
| `npm run test:preview-gate` | 51 | PASS |
| `npm run test:key-attestation` | 19 | PASS |
| `npm run test:session-access-pair` | 55 | PASS |
| `npm run test:analyze-session-access` | suite | PASS |
| `npm run test:specialist-access-policy` | suite | PASS |
| `npm run test:expert-code-auth` | suite | PASS |
| `npm run test:pilot-isolation` | 8 reported cases | PASS |
| `npm run test:usage-session-owner` | suite | PASS |
| `npm run test:bound-review-session` | suite | PASS |
| `npm run test:specialist-memberships` | suite | PASS |
| `npm run test:medical-record` | suite | PASS |
| `npm run test:my-practice-patient-cabinet` | suite | PASS |
| `npm run test:practice-financial-mode` | suite | PASS |
| `npm run test:my-practice-booking` | suite | PASS |
| `npm run test:my-practice` | 15 script-level suites | PASS |
| `node scripts/test-health-diary-auth.js` | 7 reported checks | PASS |
| `node scripts/test-health-diary-comprehensive.js` | 12 reported checks | PASS |
| `node scripts/test-health-diary-mock.js` | 11 reported checks | Assertions PASS; process не завершился сам |
| `node scripts/test-three-organization-access.js` | 3×3 matrix | PASS |
| `node scripts/test-module-entitlements.js` | 17 | PASS |
| `node scripts/test-module-resolution.js` | 28 | PASS |
| `node scripts/test-intent-isolation.js` | 89 | PASS |
| `npm run test:database-architecture` | 12 | PASS |
| `npm run build` | 25 script-level suites + Vite | PASS |
| `npm run e2e:a38-ui` | browser suite | PASS |
| `npm run e2e:a39` | browser suite | PASS |
| `npm run test:patient-tour:browser` | 10 | PASS |
| `node scripts/e2e-my-practice-integration.mjs` | 0 | BLOCKED — bundled Playwright Chromium отсутствует |
| `git diff --check` | 1 command | PASS |
| `git diff --cached --check` | 1 command | PASS |
| Secret scan tracked + untracked | 0 matches | PASS |

Первый restricted `npm run build` прошёл все pre-Vite suites и остановился на
`EPERM` при записи `node_modules/.vite-temp`. Повтор той же команды с разрешённой
локальной записью завершился exit 0; это sandbox limitation, не code failure.
Vite сохранил неблокирующее предупреждение о chunk > 500 kB.

`test-health-diary-mock.js` напечатал полный PASS, но импорт `api/analyze.js`
поднимает глобальный пятиминутный cleanup interval из rate limiter. После 30
секунд процесс был остановлен вручную. Assertions не падали, но harness требует
отдельного исправления, прежде чем его можно считать clean exit.

## 13. Синтетические записи и очистка

Все Test DB проверки использовали run ID
`SEC003-A3A5-IT-20261125-1795618730723` и случайные идентичности.

| Набор | Созданные сущности | Очистка |
| --- | --- | --- |
| Health bootstrap | session, body client, intake, continuation credential, wallet, ledger | PASS — inner transaction rollback, aggregate remaining 0 |
| Health conflict / external roles | Patient B attempt, anon/authenticated direct calls | PASS — partial/side-effect rows 0 |
| A3 | organization, specialist, membership, invitation, assignment | PASS — rollback, remaining 0 |
| A5 | organization, specialist, encounter version | PASS — rollback, remaining 0 |

Широкие DELETE, TRUNCATE, reset и seed не выполнялись. Существующие пациенты,
специалисты и пользовательские записи не использовались.

## 14. Дефекты, блокеры и остаточные риски

### BLOCKER — неполный current-HEAD application runtime

**Воспроизводимость:** integration worktree не содержит `.env.local`; Test
service credential, continuation pepper и client signing secret недоступны.

**Влияние:** невозможно честно запустить локальный `dev:all` и проверить через
реальные server handlers Support/Health save → exchange → cabinet → history →
diary, а также My Practice handler → Test DB. Копирование секретов из другой
среды или публикация Preview не выполнялись.

**Рекомендация:** создать отдельный локальный runtime env только для Test,
аттестовать ref/fingerprint/financial mode, затем повторить блокирующую API и
browser матрицу. Секреты не сохранять в Git.

### LOW — Health diary mock process не завершается

Все 11 сообщённых assertions PASS, но глобальный `setInterval` rate limiter
оставляет event loop активным. Нужна test-only disposal/unref или явное
завершение harness. Это не доказанный runtime access defect.

### LOW — один устаревший browser harness требует bundled Chromium

`e2e-my-practice-integration.mjs` не указал installed Chrome channel и не
нашёл Playwright headless shell. A3.8/A3.9/patient-tour browser suites с
доступным Chrome прошли; пакет браузера не скачивался.

### MEDIUM residual — Supabase security advisor

`btree_gist` установлен в `public` (`extension_in_public`, WARN). Изменение
extension schema вне данного этапа и требует отдельного migration review.

### External residual

Официальный статус Supabase продолжает показывать общий incident API endpoint
degradation в `Monitoring`, хотя Test project и все выполненные catalog/runtime
SQL были доступны. Перед новым E2E окном статус нужно проверить повторно.

## 15. Итоговое состояние Git и Supabase

### Git до создания этого отчёта

```text
## codex/sec-003-a3a5-integration
?? docs/releases/SEC-003-A3A5-HEALTH-MIGRATION-APPLY.md
```

Tracked и staged diff отсутствовали; `qwen-r234b-preaudit.md` не изменён.
После создания отчёта ожидаемо добавлен только этот untracked Markdown-файл.
Commit, push, merge, PR и deployment не выполнялись.

### Supabase после тестов

- project `ACTIVE_HEALTHY`;
- ledger `50/50`, duplicates `0`, pending `0`;
- Health RPC/ACL без изменений;
- synthetic runtime rows `0`;
- schema migration, repair, DDL persistent changes и Production calls
  отсутствовали.

## 16. Рекомендации для контрольного Preview

1. Пока **не переходить к Preview**: сначала закрыть блокирующий локальный
   current-HEAD runtime pass.
2. Подготовить ephemeral Test-only env; отдельно аттестовать exact project ref,
   service-key fingerprint, continuation pepper и отсутствие
   `MY_PRACTICE_FINANCIAL_MODE`.
3. Повторить Support и Health end-to-end через реальные handlers с Patient A/B
   и Specialist A/B: save, exchange, rotation, cabinet, conversations, diary,
   cross-owner/module/org denials и side-effect checks.
4. Выполнить My Practice handler → Test DB matrix без booking mutations либо с
   ожидаемым `FINANCIAL_MODE_REQUIRED`.
5. Исправить/обойти только test harness lifecycle и Playwright channel; не
   менять продуктовую логику в рамках acceptance.
6. После PASS повторить `git status`, `git diff --check`, secret scan, Supabase
   ledger/catalog/health advisors и только тогда рассматривать controlled
   integrated Preview.

## 17. Финальный вердикт

**BLOCKED — INTEGRATION TESTING**

Протестированные пути не выявили access-control defect: SEC-003, Test DB
Health atomicity/ACL, A3 relation isolation, A5 immutable scope, My Practice,
финансовый fail-closed и build прошли. Однако обязательные current-HEAD
browser/API/data end-to-end сценарии Support и Health не могут считаться
проверенными без безопасного локального подключения к Test. По правилам этапа
непроверенные критические сценарии не позволяют выдать `READY FOR INTEGRATED
PREVIEW`.
