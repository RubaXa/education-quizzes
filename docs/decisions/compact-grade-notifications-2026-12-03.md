---
id: decision.compact-grade-notifications-2026-12-03
status: accepted
implementation: implemented
created: 2026-12-03
updated: 2026-12-27
parent: shared.design.telegram
uses:
  - module.synchronization.event-queue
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

Изменение 27.12.2026 после примера с сочинением уточняет [формат](../shared/design/telegram.md#grade-summary).
Раньше журнал передавал расчёт в diff, но packages/education-runtime/event-queue.mjs
отбрасывал его на входе в очередь. Обе оценки выводились отдельно с повтором
вида работы и пустой строкой динамики. Очередь сохраняет контекст после проверки
схемы и диапазонов. Один вид работы за день занимает одну строку с обеими
отметками, новой средней и стрелкой её изменения. При отсутствии подтверждённой
базы выводится только известная часть. Недельная сводка и прогноз из карточки
убраны. Исправление видно отдельно по старой и новой отметкам.

## Действия и роли

Семейное сообщение сохраняет владельца, период, дату и вид работы. Источник
и baseline не требуют новых чтений. Старые events/outbox исполняются неизменно;
обогащение контекста не меняет semanticHash и не рассылает историю. Ни оценка,
ни учебный зачёт, ни самостоятельность не меняются из-за нового оформления.
Общий TelegramNotificationPreview использует тот же formatter; отдельной
композиции семейной карточки не создано. Кнопки и другие типы уведомлений
сохраняются. Направление передаётся стрелкой в любой теме Telegram.

## Проверки

Приёмка от 27.12 связывает [ветку графа](../modules/synchronization/subject-decision-graph.md#grade-digest)
с [экраном UI Kit](../shared/design/ui-kit.md#telegram-уведомления).
Через `packages/education-runtime/event-queue.mjs` должны пройти оба события
с валидным числовым контекстом. При проверке дайджеста сравниваются количество
строк, обе отметки и одна дельта. Проверка одного шаблона этот дефект не выявляет.

Затронутая цепочка:

- `packages/education-presentation/grade-notification.mjs`, `packages/education-presentation/grade-notification.d.mts`: подтверждённые веса, даты, проценты и безопасный числовой payload.
- `packages/telegram-notifications/adapters/source-mesh.mjs`: один полный журнал и прежняя идентичность отметки.
- `packages/telegram-notifications/application/source-pipeline.mjs`, `packages/telegram-notifications/domain/diff.mjs`, `packages/telegram-notifications/domain/events.mjs`: allowlist, partition и прежняя средняя; отсутствие массового replay.
- `packages/education-presentation/notification.mjs`, `packages/telegram-notifications/domain/renderer.mjs`: единый краткий вид и старые форматы доставки.
- `src/components/TelegramNotificationPreview.tsx`, `src/components/TelegramNotificationPreview.css`, `scripts/check-telegram-preview-viewport.mjs`: тот же пример, перенос строк,320/390/540px, высота и отсутствие внешних запросов.
- `packages/telegram-notifications/grade-summary.integration.test.mjs`, `packages/telegram-notifications/source-mesh-integration.test.mjs`, `packages/education-presentation/notification.test.mjs`, `packages/telegram-notifications/renderer.test.mjs`: weighted delta, исправление, несколько новых отметок, legacy baseline, период, неполнота и durable receipt без повторов.
- `scripts/telegram-runtime.mjs`, `packages/telegram-notifications/operations/readiness.test.mjs`: обнаруженная при выпуске ложная mesh_credentials_unavailable воспроизводится на внешних настроенных каталогах. Диагностика получает действующие пути worker, сохраняя реальную owner-проверку и закрытые секреты; default-каталог остаётся прежним.

### Проверка двойной оценки в UI Kit

Для `src/components/TelegramNotificationPreview.tsx` и
`scripts/check-telegram-preview-viewport.mjs` действует одна контрольная пара:
шаблон «Оценка» строит две независимые записи из учебного примера, далее общий
digest показывает одно название, обе отметки и итоговую динамику. На 320, 390
и 540 px проверяется число видимых строк и отсутствие обрезки. Проверка
`src/UiKit.test.tsx` сравнивает текст и число абзацев. Тест домена прогоняет
нормализацию, штатный обработчик и повторную доставку до локального журнала
событий с проверкой обоих ID.

## Согласование

Прямой запрос03.12.2026 после снимка Telegram: кратко показать оценку,
улучшение/ухудшение, последние оценки, изменение средней и недели, риск5,
используя иконки/стрелки/проценты. Это разрешает изменение формата и выпуск
действующего worker; не разрешает выдумывать шанс итоговой оценки или
переотправлять старые учебные события как новые.


27.12.2026 родитель запросил по сообщению с двумя оценками за сочинение одну
строку в стиле котировок. Согласованы сокращение сводки до баллов, среднего
и дельты, исправление потери контекста при передаче и обновление worker.
Регрессия относится к packages/education-runtime/event-queue.mjs и проверяется
сквозным тестом packages/telegram-notifications/grade-summary.integration.test.mjs.
