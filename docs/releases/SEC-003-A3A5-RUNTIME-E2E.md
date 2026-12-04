# SEC-003 + A3/A5 — Test Runtime Recovery & E2E

- Дата: 2026-11-25 18:27 MSK
- Режим: **TEST RUNTIME RECOVERY / NO PRODUCT CHANGES**
- Worktree: `/Users/macintosh/Documents/ChatGPT/Точка опоры-sec-003-a3a5-integration`
- Ветка: `codex/sec-003-a3a5-integration`
- HEAD: `a2e67431d7c0f31ca45e9e172fc95ac3e4ae6cea`
- Разрешённый Supabase ref: `eehyehlhiyztciaezaus`
- Production ref `blwogrdezfhprdpdnxtn`: **не использовался**
- Итог: **BLOCKED — RUNTIME E2E**

## 1. Краткий итог

Безопасный локальный Test runtime восстановить не удалось. Основная рабочая
копия не содержит значения runtime-секретов. Read-only Vercel Preview pull из
allowlisted проекта `tochka-opori-test` подтвердил наличие нужных переменных,
но их значения сохранены как Vercel Secret/Sensitive и поэтому не могут быть
прочитаны обратно. Полученный локально файл содержал только скрытые
placeholder-значения для критических секретов.

Проверка остановлена до первого запуска API runtime и до первого
current-HEAD запроса. Это ожидаемое fail-closed поведение: Runtime Isolation и
Key Attestation нельзя выдать за PASS без фактического Test service credential.
Ни один runtime API handler, browser E2E или синтетическая запись этого этапа
не запускались.

## 2. Источники конфигурации

Проверены только доступные копии проекта и точный allowlisted Vercel Test
project.

| Источник | Результат |
| --- | --- |
| Integration worktree | `.env.local` отсутствует |
| Основная рабочая копия | `.env.local` содержит только `VERCEL_OIDC_TOKEN`; не копировался и не изменялся |
| Основная `.vercel/project.json` | PASS — `tochka-opori-test`, project ID `prj_BSzyfSJjjrCTI0RieWuVxR8qh3el` |
| Vercel metadata, integration branch | Отдельных branch overrides нет |
| Vercel metadata, `codex/sec-003-legacy-bypass` | Есть Test-only URL, credential, fingerprint, pepper и purpose |
| Общий Test Preview scope | Есть `CLIENT_API_SIGNING_SECRET` |
| Read-only Vercel CLI pull | Выполнен только для Test Preview и branch `codex/sec-003-legacy-bypass`; remote env не изменялся |

Vercel документирует, что значения типа Secret/Sensitive после сохранения
нечитаемы и могут только использоваться deployment runtime либо заменяться:
<https://vercel.com/docs/environment-variables/sensitive-environment-variables>.

## 3. Защита локальной конфигурации

- Pull выполнялся в уникальный каталог `/private/tmp`, не в репозиторий.
- Временный env-файл был создан с правами `0600`.
- Значения секретов не выводились в терминал, отчёт или чат.
- После metadata-проверки файл и каталог точечно удалены; проверено их
  отсутствие.
- Ни одна переменная из pull-файла не передавалась процессу приложения.
- `OPENAI_API_KEY_test`, voice/live, telemetry, Langfuse и financial variables
  не наследовались и не использовались.
- В target `.gitignore` правила `.env.local` и `.env*` покрывают будущий
  `.env.runtime-e2e.local`.
- Service credential не попадал в Vite/client bundle.

## 4. Точный runtime allowlist и блокеры

Перечень выведен из `runtime-isolation.js`, `runtime-database-policy.js`,
`database-architecture.js`, `lib/supabase.js`, continuation/client-token code и
My Practice gates.

| Переменная | Нужна | Состояние |
| --- | ---: | --- |
| `SUPABASE_URL` | да | PASS — exact Test URL подтверждён |
| `DEPLOYMENT_PURPOSE` | да | PASS — `test` |
| `EXPECTED_SUPABASE_PROJECT` | да | PASS — `eehyehlhiyztciaezaus` |
| `SUPABASE_SERVICE_ROLE_KEY` | да | **MISSING** — Vercel вернул non-readable placeholder |
| `EXPECTED_SUPABASE_SERVICE_ROLE_KEY_SHA256` | да | **MISSING** — Vercel вернул non-readable placeholder |
| `CONTINUATION_SECRET_PEPPER` | да | **MISSING** — Vercel вернул non-readable placeholder |
| `CLIENT_API_SIGNING_SECRET` | да | **MISSING** — значение Vercel Secret не выгружено |
| `MY_PRACTICE_SERVER_ENABLED` | для My Practice | branch-local Test значение для current branch отсутствует; не включалось |
| `MY_PRACTICE_REQUIRE_TEST_DB` | для My Practice | branch-local Test значение для current branch отсутствует; не включалось |
| `MY_PRACTICE_ALLOWED_SUPABASE_REF` | для My Practice | должно быть exact Test ref; не задавалось |
| `MY_PRACTICE_FINANCIAL_MODE` | нет | PASS — не задавался; `test_credits` не включался |

Metadata-проверка candidate pull показала, что service credential не имеет
допустимого JWT/`sb_secret_` формата, fingerprint не совпадает, pepper короче
32 bytes и совпадает с тем же скрытым placeholder. Это не значения секретов и
не может использоваться для Runtime Isolation.

`SUPABASE_ANON_KEY`, `OPENAI_API_KEY`, voice/live keys, email keys и admin
tokens для запланированной server-handler матрицы не требуются и намеренно не
добавлялись.

## 5. Runtime preflight

| Контроль | Статус | Фактический результат |
| --- | --- | --- |
| Exact worktree / branch / HEAD | PASS | Совпадает с утверждённым target |
| Production exclusion | PASS | Production ref и credentials не использовались |
| Supabase Test target | PASS (metadata) | exact URL/ref подтверждены |
| Service credential ownership | BLOCKED | Фактическое значение недоступно |
| Runtime Isolation | BLOCKED | Реальный credential/pepper отсутствуют; runtime не запускался |
| Key Attestation | BLOCKED | Нечего аттестовать; placeholder не принимался за ключ |
| Supabase Test health | PASS | `ACTIVE_HEALTHY`, `eu-west-1`, PostgreSQL `17.6.1.155` |
| Migration ledger | PASS | 50 rows / 50 distinct versions; Health row одна |
| Pending migrations | PASS (previous gate) | 0 по предыдущему отчёту; ledger сейчас остаётся 50/50 |
| Booking mutations fail-closed | PASS (previous gate) | Не повторялось; предыдущая catalog/regression проверка PASS |
| Нет fallback на `test_credits`/legacy RPC | PASS (previous gate) | Не повторялось; financial mode не задавался |
| Paid AI/voice/telemetry | PASS | Runtime не запускался; ключи не передавались |
| Supabase global status | WARN | Incident `API endpoint degradation observed Nov 13-16` остаётся `Monitoring` |

Актуальный внешний статус: <https://status.supabase.com/>. Наличие общего
Monitoring-инцидента не меняет главный блокер этого этапа — отсутствие
доступного локального credential set.

## 6. Runtime API integration matrix

По правилу preflight ни один сценарий ниже не запускался. Это `BLOCKED`, а не
`FAIL` продукта и не `PASS` по mocks.

| Область | Положительные сценарии | Негативные сценарии | Итог |
| --- | --- | --- | --- |
| Support | create/save, continuation exchange, restore, cabinet, history, diary, specialist link | invalid/foreign credential, cross-patient/module, ID substitution | BLOCKED — runtime не стартовал |
| Health | bootstrap handler, exchange, restore, cabinet, diary, history | legacy bypass, foreign owner, cross-patient/module | BLOCKED — runtime не стартовал |
| A3 | оба patient cabinet, history, assigned specialist | foreign patient/owner/specialist | BLOCKED — runtime не стартовал |
| A5 | medical record, immutable history, draft summaries | unauthorized specialist, foreign owner/org, direct mutation attempts through API | BLOCKED — runtime не стартовал |
| My Practice | login, clients, clinics, services, schedule, synthetic persistence | cross-specialist/org, unauthorized medical record, financial bypass | BLOCKED — runtime не стартовал |

Проверенные ранее unit/mock/Test-DB transaction результаты остаются в
`SEC-003-A3A5-INTEGRATION-TESTING.md`; они не переименованы в runtime E2E.

## 7. Регрессии по категориям

По указанию «не повторять уже успешно завершённые этапы» ранее прошедшие
SEC-003, FIX2, Runtime Isolation unit matrix, Key Attestation mocks, A3, A5,
My Practice, financial isolation, browser mocks и full build не запускались
повторно после раннего config blocker.

| Категория | Результат этого этапа |
| --- | --- |
| Unit tests | NOT RERUN — предыдущий PASS |
| Mock tests | NOT RERUN — предыдущий PASS |
| Реальная Test-схема | READ-ONLY PREFLIGHT — project healthy; ledger 50/50 |
| Runtime API integration | 0 сценариев; BLOCKED до старта |
| Browser E2E | 0 сценариев; runtime отсутствует |
| `npm run build` | NOT RERUN — предыдущий PASS; до кода изменений нет |
| `git diff --check` / cached | PASS до создания отчёта |

## 8. Финансовая изоляция

- `MY_PRACTICE_FINANCIAL_MODE` не задавался.
- `test_credits`, `payments_disabled` и `real_payments` не включались.
- Booking mutation не вызывалась.
- Ни один paid AI, voice, email или telemetry provider не вызывался.
- Результаты предыдущего catalog/regression gate: booking RPC без оплаты
  отсутствуют, legacy fallback не найден, financial path fail-closed.

## 9. Синтетические данные и очистка

Этот этап не создавал test-run identities и не выполнял Supabase writes.
Следовательно, точечная DB cleanup не потребовалась и остаточных записей от
этого этапа нет. Широкие `DELETE`, `TRUNCATE`, reset, migration repair и DDL не
выполнялись.

Единственный временный локальный env-файл был точечно удалён. Основная рабочая
копия не изменялась.

## 10. Обнаруженные блокеры и остаточные риски

### BLOCKER — Vercel Secret values нельзя восстановить локально

`SUPABASE_SERVICE_ROLE_KEY`, attested fingerprint,
`CONTINUATION_SECRET_PEPPER` и `CLIENT_API_SIGNING_SECRET` существуют в
allowlisted Test project, но сохранены как non-readable Secret/Sensitive.
Vercel не возвращает их через API, connector или `env pull`.

Это ожидаемое поведение Vercel, а не дефект репозитория. Подмена скрытых
значений, генерация нового pepper/signing secret или ротация service key в этом
этапе запрещены.

### BLOCKER — current branch не имеет собственного My Practice Test override

Для `codex/sec-003-a3a5-integration` нет branch-specific My Practice runtime
configuration. Даже после восстановления общих secrets нужно отдельно
подтвердить безопасный способ Test-only запуска My Practice gate текущего HEAD,
не эмулируя вручную доверенную Vercel identity вопреки комментариям
`.env.example`.

### External WARN — Supabase status

Глобальный Supabase status всё ещё показывает API degradation incident в
состоянии `Monitoring`. Exact Test project при read-only preflight имеет
`ACTIVE_HEALTHY`.

## 11. Безопасное восстановление владельцем проекта

Не передавать значения через чат.

1. Получить **существующий** server key проекта `eehyehlhiyztciaezaus` в
   Supabase Dashboard → Settings → API Keys либо из исходного Test secret
   manager. Официальная инструкция:
   <https://supabase.com/docs/guides/getting-started/api-keys>.
2. В target worktree локально запустить
   `npm run verify:preview-key -- --clipboard`. Скрипт очищает clipboard с
   ключом, проверяет exact Test endpoint и возвращает SHA-256 fingerprint.
3. Восстановить исходные Test `CONTINUATION_SECRET_PEPPER` и
   `CLIENT_API_SIGNING_SECRET` из password manager/первичного secure source.
   Vercel не может показать сохранённые значения обратно. Если исходники
   потеряны, остановиться: ротация запрещена текущим этапом и может нарушить
   действующие continuation credentials/tokens.
4. Добавить только allowlisted переменные в
   `.env.runtime-e2e.local` внутри integration worktree, установить права
   `0600`; файл уже покрыт `.gitignore` правилом `.env*`.
5. Не добавлять `OPENAI_API_KEY`, live/voice/telemetry keys и
   `MY_PRACTICE_FINANCIAL_MODE`.
6. Отдельно согласовать Test-only My Practice runtime identity для current
   branch. После этого повторить только незавершённые runtime API/browser
   сценарии этого отчёта.

## 12. Итоговое состояние Git и Supabase

До создания отчёта target worktree содержал только два ожидаемых untracked
отчёта предыдущих этапов. Tracked и staged diff отсутствовали. Этот файл —
третий ожидаемый untracked отчёт. Commit, push, merge, deployment и Vercel env
mutation не выполнялись.

Supabase после этапа:

- Test project `ACTIVE_HEALTHY`;
- ledger `50/50`, Health migration одна;
- DB writes и synthetic records этого этапа: `0`;
- schema/ledger/RPC/financial mode без изменений;
- Production calls: `0`.

## 13. Финальный вердикт

**BLOCKED — RUNTIME E2E**

Конфигурационный блокер подтверждён и локализован. Fail-closed preflight
сработал правильно: приложение, реальные API handlers и browser E2E не были
запущены с неполными либо скрытыми credentials. Переходить к integrated
Preview нельзя до безопасного локального восстановления четырёх существующих
Test-only значений и отдельного подтверждения My Practice Test runtime для
current branch.
