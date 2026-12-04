# SEC-003 + A3/A5 — Safe Remote Branch & Preview Env

Дата: `2026-11-25`
Контрольный момент отчёта: `2026-11-25T16:30:02Z`
Deployment выполнен: **нет**

## 1. Итог

Удалённая ветка `codex/sec-003-a3a5-integration` безопасно создана non-force
push. Автоматический Git deployment подавлен документированным точным правилом
`git.deploymentEnabled`; после push не обнаружено ни Vercel deployment, ни
GitHub Actions run.

Созданы ровно семь разрешённых Config variables с областью
`Preview + codex/sec-003-a3a5-integration`. Общие Preview и Production entries,
Sensitive secrets, Deployment Protection, Supabase schema/ledger и финансовый
режим не изменялись.

До protected Preview остаётся один обязательный security blocker:
`EXPECTED_SUPABASE_SERVICE_ROLE_KEY_SHA256` для фактически наследуемого общего
Preview server key не имеет независимо подтверждённого fingerprint. Fingerprint
другой ветки не использован. `SITE_URL` также не задан до появления первого
подтверждённого protected Preview URL и остаётся частью согласованного
двухэтапного плана.

**BLOCKED — KEY ATTESTATION FINGERPRINT REQUIRED**

## 2. Исходный и новый SHA

| Поле | Значение |
| --- | --- |
| Repository | `Shvachkomax/Tochka-Opori` |
| Worktree | `/Users/macintosh/Documents/ChatGPT/Точка опоры-sec-003-a3a5-integration` |
| Branch | `codex/sec-003-a3a5-integration` |
| Утверждённый parent | `a2e67431d7c0f31ca45e9e172fc95ac3e4ae6cea` |
| Новый technical commit | `350d3c812038df9f08b7cd01c715d758b2624f8b` |
| Commit message | `chore(vercel): disable integration branch auto-deploy` |
| Remote ref | `refs/heads/codex/sec-003-a3a5-integration` |
| Remote SHA | `350d3c812038df9f08b7cd01c715d758b2624f8b` |

GitHub compare подтвердил:

- status `ahead`;
- `ahead_by=1`, `behind_by=0`, total commits `1`;
- merge base точно `a2e67431d7c0f31ca45e9e172fc95ac3e4ae6cea`;
- единственный файл — `vercel.json`;
- `5` additions, `0` deletions.

## 3. Vercel project inventory до push

Authenticated Vercel account содержит одну team:

- team ID `team_jz62HvP7dHkV2B8RVFGPzRom`;
- slug `maxim-shvachko-s-projects`;
- plan `pro`.

Team inventory содержит 10 projects. Exact `repoUrl` filter и Git deployment
context нашли только один project, связанный с
`https://github.com/Shvachkomax/Tochka-Opori`:

| Project | ID | Git link | Root | Production Branch | Preview auto-create |
| --- | --- | --- | --- | --- | --- |
| `tochka-opori-test` | `prj_BSzyfSJjjrCTI0RieWuVxR8qh3el` | GitHub `Shvachkomax/Tochka-Opori`, repo ID `1245716819` | `.` | `main` | enabled до branch rule |

`link.deployHooks=[]`; Git fork protection включена. Project
`commandForIgnoringBuildStep` игнорирует только `main` и допускает другие
ветки. Этот механизм **не** использовался как доказательство подавления
deployment.

Проекты, потенциально относящиеся к контуру по имени, дополнительно проверены:

| Project | Git link | Root | `previewDeploymentsDisabled` | `createDeployments` |
| --- | --- | --- | --- | --- |
| `tochka-opori-medical-staging` | `null` | `.` | `true` | `disabled` |
| `zemlyanichnye-polyany` | `null` | `.` | `null` | `disabled` |
| `tochka-opori-pneumo-test` | `null` | `.` | `true` | `enabled`, но repository link отсутствует |
| `tochka-opori` | `null` | `.` | `true` | `enabled`, но repository link отсутствует |
| `tochka-opori-anmed-test` | `null` | `.` | `true` | `enabled`, но repository link отсутствует |
| `tochka-opori-kgmu-test` | `null` | `.` | `true` | `disabled` |

Следовательно, push этого repository мог быть получен только Test-project
`prj_BSzyfSJjjrCTI0RieWuVxR8qh3el`. Production и white-label projects не имеют
Git link на repository и не могли создать Git-triggered deployment от этого
push.

## 4. GitHub Actions и другие triggers

В commit присутствуют только два workflow:

1. `.github/workflows/clinical-consolidation-preview.yml` — push только в
   `feature/clinical-consolidation-preview` и
   `feature/clinical-main-integration`, плюс manual dispatch.
2. `.github/workflows/pilot-integration-gate.yml` — только pull request в
   `main` и manual dispatch.

Ни один workflow не соответствует push в
`codex/sec-003-a3a5-integration`. Repository scan не нашёл `vercel deploy`,
`--prod`, `VERCEL_TOKEN`, Vercel Deployment API, `repository_dispatch`,
`workflow_run` или deployment hook invocation. Другие provider configs
(`netlify`, `render`, `fly`, `wrangler`, `railway`) отсутствуют. Активных local
Git hooks нет.

После push публичный GitHub Actions API вернул:

```text
total_count = 0
workflow_runs = []
```

## 5. Точный technical diff

```diff
 {
+  "git": {
+    "deploymentEnabled": {
+      "codex/sec-003-a3a5-integration": false
+    }
+  },
   "rewrites": [
```

Все существующие `rewrites` и `functions` сохранены без изменений. Других
tracked changes в commit нет.

Документированный механизм:
<https://vercel.com/docs/project-configuration/git-configuration>.

Предыдущий `vercel.json` не имел секции `git`, поэтому конфликтующих exact или
minimatch rules не было. Новый object имеет единственное exact правило. Root
Directory связанного проекта — repository root, поэтому Vercel читает именно
этот `vercel.json`.

## 6. Commit/push проверки

До commit выполнены:

| Проверка | Результат |
| --- | --- |
| Parent = утверждённый SHA | PASS |
| `git diff --check` | PASS |
| JSON parse | PASS |
| Exact branch rule = boolean `false` | PASS |
| Changed files | только `vercel.json` |
| Diff | `5` additions, `0` deletions |
| Secret scan technical diff | PASS |
| Staged scope | только `vercel.json` |
| Untracked release reports | не staged, не committed |
| `.env*` | не staged, не committed |
| `qwen-r234b-preaudit.md` | не изменён, не committed |
| App/API code | без изменений |
| Migrations/dependencies/tests | без изменений |

Перед actual push успешно выполнен non-mutating `git push --dry-run` с exact
refspec. Actual push:

```text
350d3c812038df9f08b7cd01c715d758b2624f8b:
refs/heads/codex/sec-003-a3a5-integration
```

Push выполнен без `--force`; другие refs не отправлялись. Последующий
`git ls-remote` вернул exact remote SHA.

## 7. Доказательства отсутствия auto-deploy

Baseline зафиксирован в `2026-11-25T16:20:52.237Z`: для target branch во всех
семи проверяемых Tochka/white-label project IDs было `0` deployments.

После push выполнены повторные проверки:

| Контроль | Результат |
| --- | --- |
| Сразу после push: target branch deployments | `0` |
| Через ~20 секунд: target branch deployments | `0` |
| `2026-11-25T16:25:34.896Z`: любые новые deployments во всех 7 projects после baseline | `0` |
| `2026-11-25T16:30:02.635Z`: финальная повторная проверка после env configuration | `0` |
| Exact new SHA deployments | `0` |
| GitHub Actions runs по target branch | `0` |
| GitHub combined commit statuses | пусто |

Ни Preview, ни Production deployment не создавался. Сборка Vercel не
запускалась. Production Branch `main` не изменялась; merge отсутствует.

## 8. Настроенные branch-scoped variables

Все entries имеют scope:

- project `prj_BSzyfSJjjrCTI0RieWuVxR8qh3el` / `tochka-opori-test`;
- target `[preview]`;
- Git branch `codex/sec-003-a3a5-integration`;
- type `plain` / Config.

| Variable | Значение | Vercel env ID |
| --- | --- | --- |
| `DEPLOYMENT_PURPOSE` | `test` | `6xl5yMQGHLzefrgj` |
| `EXPECTED_VERCEL_GIT_COMMIT_REF` | `codex/sec-003-a3a5-integration` | `qO9Qi2HuqbECUCl2` |
| `MY_PRACTICE_REQUIRE_TEST_DB` | `true` | `19mlu409CUsCKTBg` |
| `MY_PRACTICE_SERVER_ENABLED` | `true` | `GXaJfT1AYUbfs2bC` |
| `MY_PRACTICE_ALLOWED_SUPABASE_REF` | `eehyehlhiyztciaezaus` | `K0JhD8H9DozpwyTS` |
| `VITE_ENABLE_MY_PRACTICE_PILOT` | `true` | `ZONk307B3fOVRu2d` |
| `VITE_ENABLE_MY_PRACTICE_SERVER_UI` | `true` | `QibH4zSJdizaJufj` |

Batch result: `created=7`, `failed=0`. Read-back target branch filter вернул
ровно эти семь entries с правильными values/scopes.

### Не изменённые inherited entries

Metadata IDs и `updatedAt` общих entries остались прежними:

| Variable | ID | Scope | `updatedAt` |
| --- | --- | --- | --- |
| `SUPABASE_SERVICE_ROLE_KEY` | `Wq7fSfYjrKEzN5cp` | common Preview Sensitive | `1793179277404` |
| `CONTINUATION_SECRET_PEPPER` | `jszVQ5MlYJNideIJ` | common Production+Preview Sensitive | `1793179279345` |
| `CLIENT_API_SIGNING_SECRET` | `hkDT7iBiANf8YOub` | common Production+Preview Sensitive | `1793179278322` |
| `EXPECTED_SUPABASE_PROJECT` | `F8hJBhfpLzAVfCyc` | common Preview Config | `1793179776942` |
| `SITE_URL` | `VSMfDt1L0PzULIl8` | common Preview Config | `1793179776942` |

Sensitive values не извлекались и не выводились. Production env mutation не
выполнялась.

## 9. Key Attestation

### Состояние

`EXPECTED_SUPABASE_SERVICE_ROLE_KEY_SHA256` не создан для target branch и не
существует в common Preview scope. Единственный существующий fingerprint entry
относится к `codex/sec-003-legacy-bypass` и имеет ID `C4vyhp5ZQiuWrgux`.

Использовать его нельзя: legacy branch имеет собственный branch-scoped
`SUPABASE_SERVICE_ROLE_KEY`, а metadata не доказывает byte-for-byte совпадение с
общим Preview key, который наследует текущая ветка.

### Минимальное действие владельца

1. В Supabase Dashboard открыть exact Test project
   `eehyehlhiyztciaezaus` → **Settings → API Keys** и получить существующий
   server/service-role key. Не передавать key через чат, shell argument, отчёт
   или файл репозитория.
2. По исходному secret inventory подтвердить, что это тот же key, который уже
   хранится в common Vercel Preview `SUPABASE_SERVICE_ROLE_KEY`. Если provenance
   установить нельзя — остановиться; key не менять и не ротировать.
3. Скопировать подтверждённый key в macOS clipboard и в integration worktree
   выполнить:

   ```bash
   npm run verify:preview-key -- --clipboard
   ```

4. Требуемый результат: `VERIFIED_TEST_PROJECT` и `PASS`. Скрипт очищает
   clipboard с key, обращается только к source-controlled Test endpoint и
   возвращает SHA-256 fingerprint.
5. Добавить полученные `64 lowercase hex` как **Sensitive**, target Preview,
   branch `codex/sec-003-a3a5-integration`, key
   `EXPECTED_SUPABASE_SERVICE_ROLE_KEY_SHA256`.
6. Read-back должен показывать восемь target branch entries. Фактический runtime
   PASS подтверждается только после deployment; metadata не является PASS.

Существующие server key, pepper и signing secret не изменять.

## 10. SITE_URL

`SITE_URL` branch override не создан. Это намеренно: target branch всё ещё имеет
`0` deployments, поэтому подтверждённого protected branch URL не существует.
Inherited common Preview URL относится к другому контуру и не должен
использоваться для A3 invitations.

Безопасный двухэтапный порядок после Key Attestation:

1. вручную опубликовать первый protected cloud Preview exact new SHA;
2. подтвердить project/team/branch/SHA, `.vercel.app` host и SSO Protection;
3. получить подтверждённый same-project protected branch URL;
4. создать только branch-scoped Preview `SITE_URL` с этим URL;
5. вручную опубликовать второй Preview того же SHA;
6. только второй Preview использовать для A3 invite E2E.

Custom/Production domains и guessed hostname запрещены. Common `SITE_URL` не
менять.

## 11. Financial Isolation и Supabase

`MY_PRACTICE_FINANCIAL_MODE` отсутствует среди всех project env entries и не
создан для target branch. Следовательно, Test runtime сохраняет:

```text
FINANCIAL_MODE_REQUIRED
financialActionsAllowed = false
```

`payments_disabled`, `test_credits` и `real_payments` не активированы.
Booking/payment/confirmation mutations должны оставаться fail-closed.

Локальные проверки:

```text
Release configuration matrix: PASS
Universal runtime isolation: PASS (51 checks; 0 Supabase clients in blocked cases)
Practice financial modes: PASS
My Practice DB gate: PASS
```

Supabase read-only контроль:

| Контроль | Результат |
| --- | --- |
| Project | `eehyehlhiyztciaezaus` / `Tochka-Opori-Preview-Test` |
| Status | `ACTIVE_HEALTHY` |
| Local migrations | `50` |
| Remote migrations | `50` |
| Pending | `0` |
| Remote-only | `0` |
| Last | `20261123223548 / sec_003_health_bootstrap` |
| DB writes / schema changes | `0` |

Supabase changelog проверен; breaking changes CLI v3 не применимы, поскольку
CLI migration/schema операции не выполнялись.

## 12. Точечный rollback

### Только env configuration

Удалять только семь IDs из раздела 8 в project
`prj_BSzyfSJjjrCTI0RieWuVxR8qh3el`. Перед каждым удалением read-only проверить
`target=[preview]` и exact `gitBranch`. Эквивалентный CLI rollback для каждого
key:

```bash
vercel env rm <KEY> preview codex/sec-003-a3a5-integration \
  --project prj_BSzyfSJjjrCTI0RieWuVxR8qh3el \
  --scope maxim-shvachko-s-projects --yes
```

После удаления branch filter должен вернуть `0`. Не удалять одноимённые common,
Production или other-branch entries.

### Remote branch / technical commit

Безопаснее оставить exact disable rule: оно не влияет на другие ветки. Если
ветку требуется полностью откатить, сначала удалить её семь env entries, затем
по отдельному destructive approval удалить только remote ref
`refs/heads/codex/sec-003-a3a5-integration`.

Не push-ить обычный `git revert 350d3c8...` в существующую remote branch:
revert удалит suppression rule и сам может запустить auto-deployment. Force push
не использовать.

## 13. План ручного protected cloud Preview

План выполняется только после добавления independently attested fingerprint и
отдельного разрешения на deployment.

### 13.1 Exact clean source

1. Создать уникальный `/private/tmp` каталог через `mktemp -d`.
2. Клонировать exact remote branch без hardlinks.
3. Проверить:
   - branch `codex/sec-003-a3a5-integration`;
   - HEAD `350d3c812038df9f08b7cd01c715d758b2624f8b`;
   - parent `a2e67431d7c0f31ca45e9e172fc95ac3e4ae6cea`;
   - clean status;
   - upload не содержит `.env*`, `.vercel`, real data, exports и untracked
     reports.
4. Read-only Vercel filter должен показать восемь branch entries, включая
   independently attested fingerprint. `MY_PRACTICE_FINANCIAL_MODE` и
   branch `SITE_URL` до первого stage отсутствуют.

### 13.2 Dry run

```bash
vercel deploy --dry --json \
  --project prj_BSzyfSJjjrCTI0RieWuVxR8qh3el \
  --scope maxim-shvachko-s-projects \
  --target preview \
  --meta githubDeployment=1 \
  --meta githubCommitRef=codex/sec-003-a3a5-integration \
  --meta githubCommitSha=350d3c812038df9f08b7cd01c715d758b2624f8b
```

`--dry` не создаёт deployment. Проверить manifest и detected settings.

### 13.3 Ручной cloud build

Только после отдельного разрешения:

```bash
vercel deploy --json --yes --archive=tgz \
  --project prj_BSzyfSJjjrCTI0RieWuVxR8qh3el \
  --scope maxim-shvachko-s-projects \
  --target preview \
  --meta githubDeployment=1 \
  --meta githubCommitRef=codex/sec-003-a3a5-integration \
  --meta githubCommitSha=350d3c812038df9f08b7cd01c715d758b2624f8b
```

Не использовать `--prod`, `--prebuilt`, `--force`, env/build-env flags,
`promote`, ручной alias или domain assignment. Cloud build использует Vercel
env; secrets локально не извлекаются. См. <https://vercel.com/docs/cli/deploy>.

### 13.4 Post-deploy provenance gate

До app/API теста подтвердить:

- project/team = exact Test target;
- target = Preview;
- Git ref и SHA совпадают;
- Protection отвечает до приложения;
- нет Production/custom domain;
- Runtime Isolation и Key Attestation проходят реальным DB-backed request;
- Test marker находится только в `eehyehlhiyztciaezaus`;
- платные AI/voice/payment calls не выполняются.

Затем выполнить двухэтапный `SITE_URL` plan из раздела 10. Наличие deployment
или HTTP `200` не является runtime PASS.

## 14. Git и ограничения этапа

После technical commit tracked status чист. Сохранились только пять untracked
release reports предыдущих этапов; этот отчёт становится шестым untracked
report. Ни один отчёт не вошёл в commit.

Не выполнялись:

- merge или force push;
- Preview/Production deployment;
- изменение app/API code, tests, dependencies или migrations;
- Supabase writes, migration apply или ledger mutation;
- secret extraction/rotation;
- financial mode change;
- Deployment Protection change;
- изменение основной рабочей копии;
- изменение `qwen-r234b-preaudit.md`.

## 15. Оставшийся blocker и вердикт

Удалённая ветка и семь безопасных branch Config entries готовы. Auto-deploy
надёжно подавлен и фактически не произошёл. Но deployment нельзя согласовать до
independent attestation текущего inherited Test server key.

Минимальное действие владельца:

1. выполнить `npm run verify:preview-key -- --clipboard` с доказанным current
   Test server key;
2. добавить полученный fingerprint как branch-scoped Preview Sensitive
   `EXPECTED_SUPABASE_SERVICE_ROLE_KEY_SHA256`;
3. представить metadata read-back без значения key и запросить отдельное
   разрешение на первый protected cloud Preview.

**BLOCKED — KEY ATTESTATION FINGERPRINT REQUIRED**
