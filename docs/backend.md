# Хранилище кабинета

Сайт статический. Общие заявки, анкеты и чат идут в Supabase через `/api`. Адрес и открытый ключ хранилища живут на сервере Pages Functions и в `.env.local`, в сборку сайта не попадают.

Таблицы закрыты. Браузер вызывает только функции:

- `list_checked_nannies` отдаёт проверенные свободные анкеты без контакта, с городом и ролью
- `list_verified_staff` отдаёт проверенных логопедов и сотрудников без контакта
- `submit_nanny` принимает анкету с `checked = false` и ролью няня, логопед или няня-логопед и возвращает код для привязки к боту
- `submit_nanny_request` принимает заявку мамы
- `care_bot` обслуживает Telegram только с серверным секретом. Публичный `/api/rpc/care_bot` закрыт. Webhook: `/api/telegram`
- `submit_booking` принимает запись к логопеду
- `list_chat_messages` и `send_chat_message` работают по коду `MamaChat-...` или `MamaKabinet-...`
- `track_event` пишет визит и действие без имени, телефона и текста сообщений
- `load_account_cabinet` и `save_account_cabinet` читают и пишут снимок личного кабинета только после входа

Контакт няни, заявки и записи обычный посетитель с сайта не читает. Команда смотрит их в админке `/admin` после входа. Без входа эти функции отвечают отказом.

Админские функции:
- `admin_whoami` подтверждает, что вошедший есть в `admin_users`
- `admin_list_nanny_requests`, `admin_list_bookings`, `admin_list_nannies`
- `admin_set_nanny_checked` ставит или снимает бейдж проверки у няни
- `admin_list_staff`, `admin_save_staff`, `admin_set_staff_verified` ведут персонал и бейдж
- `admin_list_chat_rooms`, `admin_list_chat_messages`
- `admin_list_visitors`

Почта и пароль первого входа лежат в `.env.admin.local`. Этот файл в git не кладут.

## Облако

Проект: `logoped` в организации `Mamin kabinet`.
Адрес: `https://xbfbmrfubrlrwtiftewx.supabase.co`
Кабинет: https://supabase.com/dashboard/project/xbfbmrfubrlrwtiftewx

В `.env.local` лежат `SUPABASE_URL` и `SUPABASE_ANON_KEY`. Этот файл в git не кладут. Имена с `VITE_` для этих ключей не используют: Vite кладёт такие переменные в сборку. Секретный ключ и пароль базы в сайт и в git не кладут. На Cloudflare Pages те же `SUPABASE_URL` и `SUPABASE_ANON_KEY` задают как секреты проекта.

## Локально

Если нужен свой сервер без облака:

```bash
cd /private/var/www/rinat/logoped
npx supabase start
npx supabase db reset
```

Тогда в `.env.local` ставят `SUPABASE_URL` и `SUPABASE_ANON_KEY` из `npx supabase status`. Студия: http://127.0.0.1:54323

## Проверка анкеты

В админке нажмите **Поставить бейдж и показать в поиске**. До этого анкета в поиск не попадает. Контакт лежит в `nanny_contacts`. Заявки мам лежат в `nanny_requests`, записи к логопеду в `bookings`. Персонал лежит в `staff`.

## Бот

Функция `notify-telegram` шлёт события сайта в чаты админов. Публичный поток родителя и специалиста принимает `/api/telegram` и ходит в `care_bot` с серверным секретом. Токен, секреты и список чатов в git не кладут. Как включить бота: [telegram-bot.md](telegram-bot.md).

## Публичный сайт

Публичный сайт https://mamin-kabinet.pages.dev/ пишет заявки, анкеты и чат в облачный проект через `/api`. GitHub Pages кабинет больше не собирает.
