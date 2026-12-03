---
id: decision.complete-review-corrections-2026-12-03
status: accepted
implementation: implemented
created: 2026-12-03
updated: 2026-12-03
parent: shared.design.compact-review
uses:
  - shared.design.student-review-step
  - shared.design.ui-kit
  - service.telegram-bot.firestore
consumers:
  - student
  - parent
  - Education operator
  - Telegram worker
code:
  - packages/education-presentation/review-checklist.mjs
  - src/components/WorkReview.tsx
  - src/components/ReviewBrief.tsx
  - src/components/ReviewConversation.tsx
  - storage/student-review-edit.mjs
  - packages/telegram-notifications/adapters/source-firestore.mjs
sections:
  - основание
  - было--стало
  - действия-и-роли
  - проверки
  - согласование
---

# Все правки сразу, помощь по одному пункту

## Основание

Родитель03.12 показал цепочку уведомлений и потребовал исправить неэффективную
серийную подачу. Все замечания были известны полной проверке, но focus и
операторские формулировки направляли к одному исправлению за загрузку.
Прежняя фраза контракта о невыводе будущих шагов противоречила этой потребности.

## Было → стало

Уточнён [общий контракт](../shared/design/compact-review.md#complete-corrections).
Переиспользуется ReviewChecklist с purpose corrections, один источник для обеих
ролей и Telegram. Список виден сразу; вопрос и activity доступны отдельно,
начатая цепочка остаётся открытой. Ребро review:corrections связывает результат
с ролью; прежние источник, критерии, зачёт, история и отправка сохраняются.

## Действия и роли

Автор перечисляет все обнаруженные места без готовых ответов. Компонент не
выдумывает ошибки и не превращает неясный фрагмент в неверный. Адресная коррекция
может сослаться на проверенную страницу той же истории: текст сопоставляется
с сохранённым листом или наблюдением, чужой upload/придуманная цитата отклоняются.
Школьные требования, статус, checkedAt, фото и самостоятельность не меняются.
Сохранение вопроса/activity сохраняет часы микроответа. Ключ не читается Telegram.

## Проверки

Регрессии воспроизводят отсутствие общего списка у обеих ролей. Проверяются
публичная проекция, раскрытие фрагмента, добровольная помощь, старый режим,
сохранение текущего диалога, CAS и ссылки на историю. Сквозная Telegram-проверка
проводит длинный список через mask → normalizer → domain → несколько частей
доставки без пропуска последнего пункта. Production CSS проверяется на320px.

Затронутая цепочка и её проверки:

- `day/decision-registry.mjs`: проверенный переход от review к обеим ролям.
- `src/ui-kit/DecisionScenarioCatalog.tsx`: новое ребро открывает тот же пример полного списка, не общий неподходящий макет.
- `packages/education-presentation/review-checklist.mjs`, `src/components/ReviewChecklist.tsx`: один список, состояния и раскрытие.
- `src/components/ReviewBrief.tsx`, `src/components/ReviewConversation.tsx`, `src/components/WorkReview.tsx`, `src/lib/workReviewBrief.ts`: список до добровольной помощи, сохранённый диалог.
- `src/ui-kit/WrittenReviewSheetExample.tsx`, `scripts/check-review-brief-viewport.mjs`: настоящий компонент, обе роли и320/390/540px.
- `storage/student-review-edit.mjs`, `scripts/student-review.mjs`: общий timestamp digest, CAS, история и атомарный review.published через существующий producer.
- `packages/telegram-notifications/adapters/source-firestore.mjs`, `packages/telegram-notifications/application/source-pipeline.mjs`, `packages/telegram-notifications/domain/diff.mjs`, `packages/telegram-notifications/domain/events.mjs`: публичный mask, allowlist и изменение остатка.
- `packages/education-presentation/notification.mjs`, `packages/telegram-notifications/domain/renderer.mjs`: весь список без цитат/ключа, разбиение длинного сообщения.

## Согласование

Прямой запрос родителя03.12.2026: «Нук так исправь, потому что это просто не
эффективно» после подтверждённого разбора причины. Это разрешение исправить
подачу, а не отменить прежние зачёты, требования или историю. Объём согласован
через существующие компоненты и спецификации; новый параллельный макет не создан.
