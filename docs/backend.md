# Хранилище кабинета

Сайт статический. Общие заявки, анкеты и чат идут в Supabase.

Таблицы закрыты. Браузер вызывает только функции:

- `list_checked_nannies` отдаёт проверенные анкеты без контакта
- `submit_nanny` принимает анкету с `checked = false`
- `submit_nanny_request` принимает заявку мамы
- `submit_booking` принимает запись к логопеду
- `list_chat_messages` и `send_chat_message` работают по коду комнаты `MamaChat-...`

Контакт няни, заявки и записи с сайта не читаются. Их смотрят в кабинете Supabase.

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

В таблице `nannies` поставьте `checked = true` только после проверки. До этого анкета в поиск не попадает. Контакт лежит в `nanny_contacts`. Заявки мам лежат в `nanny_requests`, записи к логопеду в `bookings`.

## Публичный сайт

GitHub Pages берёт те же две переменные из секретов репозитория. Секреты `VITE_SUPABASE_URL` и `VITE_SUPABASE_ANON_KEY` уже заданы. Пока текущую сборку не выложили, посетители сайта общую базу не видят.
