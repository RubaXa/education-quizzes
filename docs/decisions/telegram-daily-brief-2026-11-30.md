---
id: decision.telegram-daily-brief-2026-11-30
status: accepted
implementation: implemented
created: 2026-11-30
updated: 2026-11-30
parent: service.telegram-bot.daily-brief
uses:
  - service.telegram-bot.operations
consumers:
  - parent
  - notification operator
code:
  - scripts/telegram-daily-brief.mjs
  - packages/telegram-notifications/domain/daily-brief.mjs
sections:
  - основание
  - было--стало
  - действия-и-роли
  - проверки
  - согласование
---
# Утренняя и вечерняя Telegram-сводка

## Основание

Прямой запрос30.11: в07:00 готовность к урокам и вещи с собой, в21:00 —
готовое/неготовое к следующему учебному дню с причинами. Очень коротко.

## Было → стало

Приостановленное расписание07/18/21 ссылалось на отсутствующий CLI →
два согласованных слота и реальная команда `scripts/telegram-daily-brief.mjs`.
`packages/telegram-notifications/domain/daily-brief.mjs` проверяет пакет
и строит компактные поля. `packages/telegram-notifications/domain/events.mjs`
допускает новый настоящий тип, `packages/telegram-notifications/domain/renderer.mjs`
выдаёт одну безопасную HTML-часть через общий формат. В
`packages/telegram-notifications/application/notifications.mjs` сводка исключена
из группирования школьных изменений. `scripts/telegram-bot.mjs` даёт подкоманду
daily-brief, автоматически включённую существующим installer в runtime closure.
Новый polling worker, прямой Telegram transport, фиктивные school/probe события
и изменения PWA не вводятся.

## Действия и роли

Только выбранный проверенный родитель указанного ребёнка. Ответы/фото/история,
школьный объём и права прежние. «Не подтверждено» сохраняет неизвестное.
Портфель не считается собранным по фотографии работы. Повтор одного слота
использует immutable outbox и не рассылает обновлённые варианты заново.

## Проверки

`scripts/telegram-daily-brief.test.mjs`, общий Telegram vertical slice,
runtime dependency closure, `npm run specs:generate`, `npm run check`.
Доставка подтверждается адресным sent/Telegram messageId, расписание —
readback Automation tool. Разные слоты/даты имеют разные eventId.

## Согласование

Прямое поручение пользователя30.11.2026 на два ежедневных сообщения
через Telegram; дополнительное подтверждение отдельных сообщений не требуется.
