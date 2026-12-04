# SEC-003 + A3/A5 — Acceptance Baseline Manifest

Дата фиксации: `2026-12-04`

## 1. Статус

**ACCEPTANCE BASELINE ARCHIVED**

Этот manifest фиксирует принятую интеграционную версию Support и Health после
SEC-003, A3/A5, runtime E2E и мобильной приёмки. Он не является разрешением на
Production Release Gate, merge, promotion, изменение доменов или очистку
acceptance-доступов.

## 2. Идентификаторы baseline

| Объект | Зафиксированное значение |
| --- | --- |
| Repository | `Shvachkomax/Tochka-Opori` |
| Integration branch | `codex/sec-003-a3a5-integration` |
| Accepted code SHA | `f066f1324d87635c5c7ff2c9b7cb24539ef73c1a` |
| Mobile evidence SHA | `2e43b564c2999ddabaace3149e127f3f1360510f` |
| Evidence archive SHA | `5c789abf212991879a20ad4a30aac98ad4263671` |
| Accepted deployment | `dpl_9jVgtXobHPD652V74qwDeX9F5mUX` |
| Vercel project | `tochka-opori-test` / `prj_BSzyfSJjjrCTI0RieWuVxR8qh3el` |
| Environment | Protected Preview |
| Supabase Test | `eehyehlhiyztciaezaus` |
| Last confirmed migration ledger | `51/51`, pending `0` |

`2e43b564…` является прямым потомком принятого code SHA и изменяет только
`SEC-003-A3A5-MOBILE-ACCEPTANCE-FOLLOW-UP.md`. Evidence archive `5c789abf…`
является его прямым потомком и добавляет десять технических отчётов без
изменений кода, миграций, зависимостей или конфигурации.

## 3. Accepted Preview

Accepted deployment:

- собран из exact SHA `f066f1324d87635c5c7ff2c9b7cb24539ef73c1a`;
- имеет target Preview и состояние `READY`;
- защищён Vercel Authentication;
- не имеет назначенных aliases;
- не изменяется документационными commits.

Для integration branch в `vercel.json` сохранено
`git.deploymentEnabled=false`. Репозиторные GitHub Actions не выполняют
deployment этой ветки.

## 4. Архивированные отчёты

Evidence archive `5c789abf…` сохраняет:

1. `SEC-003-A3A5-A5-RUNTIME-FIX.md`;
2. `SEC-003-A3A5-CANONICAL-OWNER-FIX.md`;
3. `SEC-003-A3A5-HEALTH-MIGRATION-APPLY.md`;
4. `SEC-003-A3A5-INTEGRATION-TESTING.md`;
5. `SEC-003-A3A5-PREVIEW-ENV-CONFIGURATION.md`;
6. `SEC-003-A3A5-PROTECTED-PREVIEW-E2E.md`;
7. `SEC-003-A3A5-PROTECTED-PREVIEW-PREFLIGHT.md`;
8. `SEC-003-A3A5-REVISION-CONFLICT-FIX.md`;
9. `SEC-003-A3A5-RUNTIME-E2E.md`;
10. `SEC-003-A3A5-SAFE-REMOTE-BRANCH.md`.

Mobile evidence сохранён отдельно в
`SEC-003-A3A5-MOBILE-ACCEPTANCE-FOLLOW-UP.md` commit `2e43b564…`.

## 5. Проверки перед архивированием

| Проверка | Результат |
| --- | --- |
| Количество архивируемых отчётов | `10` |
| Secret scan по каждому отчёту (`gitleaks --redact`) | PASS |
| High-confidence secret patterns | совпадений нет |
| `git diff --check` | PASS |
| Изменения кода приложения | отсутствуют |
| Изменения Supabase migrations/schema | отсутствуют |
| Изменения Vercel/config/env | отсутствуют |
| Коды доступа и токены в отчётах | отсутствуют |
| Приложенные мобильные изображения | в Git не добавлялись |

Тестовые доступы и acceptance fixtures сохранены без изменений.

## 6. Граница Release Gate

Baseline готов для последующей подготовки Release Gate. Production Release
Gate на этом этапе **не пройден**. Перед любым release отдельно требуются
актуальные runtime gates, проверка effective `SITE_URL`, ledger/schema
reconciliation, backup/restore evidence и явное разрешение владельца.
