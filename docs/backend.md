# Хранилище кабинета

Сайт статический. Общие заявки, анкеты и чат идут в Supabase.

Таблицы закрыты. Браузер вызывает только функции:

- `list_checked_nannies` отдаёт проверенные анкеты без контакта, с городом
- `list_verified_staff` отдаёт проверенных логопедов и сотрудников без контакта
- `submit_nanny` принимает анкету с `checked = false`
- `submit_nanny_request` принимает заявку мамы
- `submit_booking` принимает запись к логопеду
- `list_chat_messages` и `send_chat_message` работают по коду `MamaChat-...` или `MamaKabinet-...`
- `track_event` пишет визит и действие без имени, телефона и текста сообщений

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

В `.env.local` лежат адрес и открытый ключ сайта. Этот файл в git не кладут. Секретный ключ и пароль базы в сайт и в git не кладут.

## Локально

Если нужен свой сервер без облака:

```bash
cd /private/var/www/rinat/logoped
npx supabase start
npx supabase db reset
```

Тогда в `.env.local` ставят `VITE_SUPABASE_URL` и `VITE_SUPABASE_ANON_KEY` из `npx supabase status`. Студия: http://127.0.0.1:54323

## Проверка анкеты

В админке нажмите **Поставить бейдж и показать в поиске**. До этого анкета в поиск не попадает. Контакт лежит в `nanny_contacts`. Заявки мам лежат в `nanny_requests`, записи к логопеду в `bookings`. Персонал лежит в `staff`.

## Бот для администрации

Функция `notify-telegram` шлёт сообщения только в чаты из секрета. Токен и список чатов в git не кладут. Пока секреты не заданы, события копятся в админке и в Telegram не уходят. Как включить бота: [telegram-bot.md](telegram-bot.md).

## Публичный сайт

GitHub Pages берёт те же две переменные из секретов репозитория. Публичный сайт пишет заявки, анкеты и чат в облачный проект.
