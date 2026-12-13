# DOMAIN-001 — финальный брендовый домен и activation preflight

Дата проверки: 13 декабря 2026 года.

## Утверждённая адресная структура

- Support, пациент: `https://strawberry-fields.ru/`
- Support, специалист: `https://strawberry-fields.ru/specialist`
- Health, пациент: `https://health.strawberry-fields.ru/`
- Health, специалист: `https://health.strawberry-fields.ru/specialist`
- `www.strawberry-fields.ru` перенаправляется на основной Support-домен с сохранением пути и query string.
- `zemlyanichnyepolyany.ru`, его `www` и `zemlyanichnye-polyany.ru` с `www` перенаправляются на `strawberry-fields.ru` с сохранением пути и query string.
- `health.zemlyanichnyepolyany.ru` перенаправляется на `health.strawberry-fields.ru` с сохранением пути и query string.
- Кириллический домен не используется до отдельного подтверждения принадлежности владельцу.
- `fields-strawberry.ru` остаётся резервным без подключения; `ewcha.ru` не затрагивается.

## Read-only состояние регистрации и DNS

Authoritative WHOIS TCI для двух ранее приобретённых доменов показывает:

- регистратор `RU-CENTER-RU`;
- состояние `REGISTERED, DELEGATED, VERIFIED`;
- дата регистрации 16 ноября 2026 года;
- регистрация оплачена до 16 ноября 2027 года;
- authoritative nameservers: `ns3.nic.ru`, `ns4.nic.ru`, `ns8.nic.ru`.

Публичный WHOIS скрывает администратора как `Private Person`. Владелец отдельно подтвердил принадлежность `zemlyanichnyepolyany.ru`, `zemlyanichnye-polyany.ru` и `strawberry-fields.ru` своему аккаунту RU-CENTER. Для нового домена это подтверждено скриншотом личного кабинета и официальным WHOIS ТЦИ:

- регистратор `RU-CENTER-RU`;
- состояние `REGISTERED, DELEGATED, VERIFIED`;
- дата регистрации 13 декабря 2026 года;
- регистрация оплачена до 13 декабря 2027 года;
- authoritative nameservers: `ns3.nic.ru`, `ns4.nic.ru`, `ns8.nic.ru`.

В опубликованных зонах двух прежних apex-доменов отсутствуют `A`, `AAAA` и `CNAME`. Поддомены `www` и `health` пока не созданы. На обоих apex действуют почтовые записи RU-CENTER:

- MX: `mx02.nicmail.ru` (5), `mx01.nicmail.ru` (10), `mx03.nicmail.ru` (20);
- TXT SPF: `v=spf1 include:dc1.nicmail.ru include:dc2.nicmail.ru ?all`;
- отдельный TXT GlobalSign domain verification.

MX и TXT необходимо сохранить без изменений. Nameservers переносить с RU-CENTER на Vercel не требуется.

Новый домен зарегистрирован непосредственно перед проверкой; публичные резолверы пока возвращают `NXDOMAIN` для apex, `www` и `health`, поэтому у него ещё нет опубликованных A, AAAA, CNAME, MX или TXT. Делегация на RU-CENTER может распространяться некоторое время.

## Vercel preflight

В Production-проект `tochka-opori` (`prj_SeESCUVqpuz1yNdfsbZohp1eFGIx`) добавлены и подтверждены восемь DOMAIN-001 hostnames: пять прежних и три новых. Для `strawberry-fields.ru`, `www.strawberry-fields.ru` и `health.strawberry-fields.ru` Vercel показывает `verified: true`, пустой ownership challenge и отсутствие конфликтов. DNS остаётся внешним и `misconfigured`, пока владелец не добавит web-записи в RU-CENTER.

Текущие project-specific рекомендации Vercel:

| Зона | Имя | Тип | Значение | TTL |
|---|---|---|---|---:|
| `strawberry-fields.ru` | `@` | A | `216.150.1.1` | 300 |
| `strawberry-fields.ru` | `@` | A | `216.150.16.1` | 300 |
| `strawberry-fields.ru` | `www` | CNAME | `05dbc373473dbabc.vercel-dns-017.com.` | 300 |
| `strawberry-fields.ru` | `health` | CNAME | `05dbc373473dbabc.vercel-dns-017.com.` | 300 |
| `zemlyanichnyepolyany.ru` | `@` | A | `216.150.1.1` | 300 |
| `zemlyanichnyepolyany.ru` | `@` | A | `216.150.16.1` | 300 |
| `zemlyanichnyepolyany.ru` | `www` | CNAME | `05dbc373473dbabc.vercel-dns-017.com.` | 300 |
| `zemlyanichnyepolyany.ru` | `health` | CNAME | `05dbc373473dbabc.vercel-dns-017.com.` | 300 |
| `zemlyanichnye-polyany.ru` | `@` | A | `216.150.1.1` | 300 |
| `zemlyanichnye-polyany.ru` | `@` | A | `216.150.16.1` | 300 |
| `zemlyanichnye-polyany.ru` | `www` | CNAME | `05dbc373473dbabc.vercel-dns-017.com.` | 300 |

Новые TXT-записи Vercel не требуются: все восемь привязок уже имеют `verified: true`, а ownership challenge отсутствует. Существующие MX, TXT, SPF, DKIM, NS и SOA необходимо сохранить. Не добавлять apex CNAME и AAAA.

## Действия владельца в RU-CENTER

1. Войти в RU-CENTER и проверить контакт администратора, автопродление и ожидаемый договор для всех трёх подключаемых зон.
2. До изменения DNS экспортировать или сделать скриншот каждой зоны; отдельно зафиксировать NS, MX и TXT.
3. В управлении DNS-зоной добавить только перечисленные выше A/CNAME записи. Для apex использовать `@` или пустое имя — согласно интерфейсу RU-CENTER.
4. Не удалять существующие MX, TXT, SPF, DKIM, NS и SOA; не менять nameservers; не добавлять apex CNAME или AAAA.
5. Дождаться распространения DNS, затем подтвердить в Vercel `Valid Configuration` и выпуск HTTPS-сертификатов для каждого hostname.

## Последовательность активации и отката

1. Проверить compatibility patch в существующем защищённом Test Preview, затем выпустить его в Production без изменения DNS или `SITE_URL`: host-scoped правила не затрагивают старые рабочие адреса.
2. Три новых Production bindings уже добавлены; пять прежних DOMAIN-001 bindings и все старые публичные aliases сохранены.
3. Владелец вносит точные A/CNAME записи в RU-CENTER.
4. Проверить HTTPS, Support/Health, оба specialist-входа, invitations, continuation access, пути и query string на новых и прежних адресах.
5. Учитывать, что cookies и localStorage не переносятся между разными registrable domains: прежние адреса остаются доступны, а на новом домене специалист входит повторно; пользователь восстанавливает кабинет существующим continuation-кодом.
6. Только после этих проверок установить Production `SITE_URL=https://strawberry-fields.ru` и выполнить отдельный staged deployment.
7. Проверить новые invitation URLs и повторно выполнить smoke-test. Старые домены оставить доступными на переходный период.
8. Для отката удалить только новые web-записи либо вернуть их к сохранённому состоянию; старые домены и предыдущий Production deployment остаются доступны. `SITE_URL` возвращается отдельно только после отката приложения.

На этом этапе изменены только три разрешённые Vercel domain bindings. DNS, Production environment, `SITE_URL`, Production deployment, Supabase и секреты не изменены.
