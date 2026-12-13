# DOMAIN-001 — корректные домены и activation preflight

Дата проверки: 13 декабря 2026 года.

## Утверждённая адресная структура

- Support, пациент: `https://zemlyanichnyepolyany.ru/`
- Support, специалист: `https://zemlyanichnyepolyany.ru/specialist`
- Health, пациент: `https://health.zemlyanichnyepolyany.ru/`
- Health, специалист: `https://health.zemlyanichnyepolyany.ru/specialist`
- Дополнительный адрес: `zemlyanichnye-polyany.ru`, только redirect на основной домен с сохранением пути и query string.
- `www`-варианты обоих доменов также перенаправляются на основной домен.
- Кириллический домен не используется до отдельного подтверждения принадлежности владельцу.

## Read-only состояние регистрации и DNS

Authoritative WHOIS TCI для обоих доменов показывает:

- регистратор `RU-CENTER-RU`;
- состояние `REGISTERED, DELEGATED, VERIFIED`;
- дата регистрации 16 ноября 2026 года;
- регистрация оплачена до 16 ноября 2027 года;
- authoritative nameservers: `ns3.nic.ru`, `ns4.nic.ru`, `ns8.nic.ru`.

Публичный WHOIS скрывает администратора как `Private Person`, поэтому он подтверждает регистрацию, но не принадлежность конкретному аккаунту. Владелец должен проверить оба домена после входа в RU-CENTER.

В опубликованных зонах обоих apex-доменов отсутствуют `A`, `AAAA` и `CNAME`. Поддомены `www` и `health` пока не созданы. На обоих apex действуют почтовые записи RU-CENTER:

- MX: `mx02.nicmail.ru` (5), `mx01.nicmail.ru` (10), `mx03.nicmail.ru` (20);
- TXT SPF: `v=spf1 include:dc1.nicmail.ru include:dc2.nicmail.ru ?all`;
- отдельный TXT GlobalSign domain verification.

MX и TXT необходимо сохранить без изменений. Nameservers переносить с RU-CENTER на Vercel не требуется.

## Vercel preflight

Оба домена отсутствуют в team domain inventory и не подключены к Production-проекту `tochka-opori` (`prj_SeESCUVqpuz1yNdfsbZohp1eFGIx`). Vercel определяет DNS как внешний и конфигурацию как `misconfigured`, поскольку web-записи ещё отсутствуют.

Текущие project-specific рекомендации Vercel:

| Зона | Имя | Тип | Значение | TTL |
|---|---|---|---|---:|
| `zemlyanichnyepolyany.ru` | `@` | A | `216.150.1.1` | 300 |
| `zemlyanichnyepolyany.ru` | `@` | A | `216.150.16.1` | 300 |
| `zemlyanichnyepolyany.ru` | `www` | CNAME | `05dbc373473dbabc.vercel-dns-017.com.` | 300 |
| `zemlyanichnyepolyany.ru` | `health` | CNAME | `05dbc373473dbabc.vercel-dns-017.com.` | 300 |
| `zemlyanichnye-polyany.ru` | `@` | A | `216.150.1.1` | 300 |
| `zemlyanichnye-polyany.ru` | `@` | A | `216.150.16.1` | 300 |
| `zemlyanichnye-polyany.ru` | `www` | CNAME | `05dbc373473dbabc.vercel-dns-017.com.` | 300 |

После добавления доменов в Vercel необходимо повторно открыть их setup card. Если Vercel покажет другие project-specific targets или ownership TXT challenge, значения из dashboard имеют приоритет над этим preflight.

## Действия владельца в RU-CENTER

1. Войти в RU-CENTER и убедиться, что оба домена отображаются в одном ожидаемом аккаунте/договоре, проверить контакт администратора и автопродление.
2. До изменения DNS экспортировать или сделать скриншот обеих зон; отдельно зафиксировать MX и TXT.
3. После добавления доменов в Vercel Production открыть управление зоной каждого домена у RU-CENTER.
4. Если Vercel запросит TXT для подтверждения владения, сначала добавить только этот точный TXT и дождаться `verified`.
5. Добавить перечисленные выше A/CNAME записи. Не удалять MX, TXT, NS и SOA; не добавлять apex CNAME; не добавлять AAAA.
6. Дождаться распространения DNS, затем подтвердить в Vercel `Valid Configuration` и выпуск HTTPS-сертификатов для каждого hostname.

## Последовательность активации и отката

1. Выпустить проверенный compatibility patch в Production без изменения доменов: host-scoped правила не затрагивают старые адреса.
2. Добавить в Production Vercel основной apex, `www`, `health`, дополнительный apex и его `www`; публичные aliases старых доменов сохранить.
3. Получить и выполнить точные verification instructions Vercel, затем внести записи в RU-CENTER.
4. Проверить HTTPS, Support/Health, оба specialist-входа, invitations, continuation access, пути и query string.
5. Только после этих проверок установить Production `SITE_URL=https://zemlyanichnyepolyany.ru` и выполнить отдельный staged deployment.
6. Проверить новые invitation URLs и повторно выполнить smoke-test. Старые домены оставить доступными на переходный период.
7. Для отката вернуть A/CNAME к предыдущему состоянию либо удалить только новые web-записи; старые домены и предыдущий Production deployment остаются доступными. `SITE_URL` возвращается отдельно только после отката приложения.

На этом этапе DNS, Vercel bindings, Production environment и Production deployment не изменяются.
