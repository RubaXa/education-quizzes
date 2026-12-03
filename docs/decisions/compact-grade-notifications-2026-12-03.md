---
id: decision.compact-grade-notifications-2026-12-03
status: accepted
implementation: implemented
created: 2026-12-03
updated: 2026-12-03
parent: shared.design.telegram
uses:
  - service.telegram-bot.mesh
  - module.school-diary.grades
consumers:
  - parent
  - Telegram worker
  - UI Kit
code:
  - scripts/telegram-runtime.mjs
  - packages/education-presentation/grade-notification.mjs
  - packages/education-presentation/notification.mjs
  - packages/telegram-notifications/adapters/source-mesh.mjs
sections:
  - основание
  - было--стало
  - действия-и-роли
  - проверки
  - согласование
---
# Компактная динамика школьных оценок

## Основание

03.12родитель показал реальное уведомление ИЗО с повторяющимся «Новая оценка»
и потребовал быстро читаемые числа, стрелки, последние отметки, влияние на
среднюю, неделю и риск итоговой5. Отдельная отметка прежнего event не несла
этого контекста. Неподтверждённая вероятность не заменяет такой расчёт.

## Было → стало

Канонический [контракт](../shared/design/telegram.md#grade-summary) задаёт
один числовой контекст и один компактный formatter. Mesh → normalization →
diff → event → общий NotificationDigest → Telegram/UI Kit остаются прежней
цепочкой. Новая `+5` и коррекция `3 → 5 ↺` различаются. Два полных снимка
определяют влияние на среднюю; даты журнала — изменение за семь дней.
Процент показывает только долю пятёрок; риск — ориентир внимания, не прогноз
школьного решения. При неизвестных данных нет придуманной нулевой динамики.

## Действия и роли

Семейное сообщение сохраняет владельца, период, дату и вид работы. Источник
и baseline не требуют новых чтений. Старые events/outbox исполняются неизменно;
обогащение контекста не меняет semanticHash и не рассылает историю. Ни оценка,
ни учебный зачёт, ни самостоятельность не меняются из-за нового оформления.
Общий TelegramNotificationPreview использует тот же formatter; отдельной
композиции семейной карточки не создано. Кнопки и другие типы уведомлений
сохраняются. Цвет дополняется иконкой и направлением в любой теме Telegram.

## Проверки

Затронутая цепочка:

- `packages/education-presentation/grade-notification.mjs`, `packages/education-presentation/grade-notification.d.mts`: подтверждённые веса, даты, проценты и безопасный числовой payload.
- `packages/telegram-notifications/adapters/source-mesh.mjs`: один полный журнал и прежняя идентичность отметки.
- `packages/telegram-notifications/application/source-pipeline.mjs`, `packages/telegram-notifications/domain/diff.mjs`, `packages/telegram-notifications/domain/events.mjs`: allowlist, partition и прежняя средняя; отсутствие массового replay.
- `packages/education-presentation/notification.mjs`, `packages/telegram-notifications/domain/renderer.mjs`: единый краткий вид и старые форматы доставки.
- `src/components/TelegramNotificationPreview.tsx`, `src/components/TelegramNotificationPreview.css`, `scripts/check-telegram-preview-viewport.mjs`: тот же пример, перенос строк,320/390/540px, высота и отсутствие внешних запросов.
- `packages/telegram-notifications/grade-summary.integration.test.mjs`, `packages/telegram-notifications/source-mesh-integration.test.mjs`, `packages/education-presentation/notification.test.mjs`, `packages/telegram-notifications/renderer.test.mjs`: weighted delta, исправление, несколько новых отметок, legacy baseline, период, неполнота и durable receipt без повторов.
- `scripts/telegram-runtime.mjs`, `packages/telegram-notifications/operations/readiness.test.mjs`: обнаруженная при выпуске ложная mesh_credentials_unavailable воспроизводится на внешних настроенных каталогах. Диагностика получает действующие пути worker, сохраняя реальную owner-проверку и закрытые секреты; default-каталог остаётся прежним.

## Согласование

Прямой запрос03.12.2026 после снимка Telegram: кратко показать оценку,
улучшение/ухудшение, последние оценки, изменение средней и недели, риск5,
используя иконки/стрелки/проценты. Это разрешает изменение формата и выпуск
действующего worker; не разрешает выдумывать шанс итоговой оценки или
переотправлять старые учебные события как новые.
