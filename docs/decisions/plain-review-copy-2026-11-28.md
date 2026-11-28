---
id: decision.plain-review-copy-2026-11-28
status: accepted
implementation: implemented
created: 2026-11-28
updated: 2026-11-28
parent: shared.design.compact-review
uses:
  - module.reviews.review-criteria-provenance
  - module.reviews.method-guided-solutions
  - shared.design.student-review-step
consumers:
  - parent
  - student
  - review author
code:
  - src/components/ReviewBrief.tsx
  - src/components/ParentTaskGuide.tsx
  - src/components/GuidanceStageContent.tsx
  - src/components/TaskGuidance.tsx
  - src/components/WorkReview.tsx
sections:
  - основание
  - было--стало
  - действия-и-роли
  - проверки
  - согласование
---

# Короткие объяснения по самой работе

## Основание

Семья28.11 попросила пройти остальные разборы, убрать повторы и тяжёлый язык.
Порядок: запись ученика → что получилось → что улучшить. Новая оценка не нужна.
Выбран существующий путь review → review.support → view.component и его
родительская/ученическая ветви; другие источники и задания не создаются.

## Было → стало

Одна мысль повторялась в нескольких полях. В родительском этапе запись могла
быть скрыта после объяснения. Теперь она первая; заголовок содержит знак и
название, состояние остаётся в доступном имени. Точные повторы отображаются
один раз. Пересказ по сходству, обрезка и автоматическое упрощение запрещены.
Сам текст сокращает автор, сверяя прежний вывод, источник и допустимые ответы.
Неизменённый длинный текст остаётся доступен целиком; CSS не маскирует его.

Затронуты `src/components/ReviewBrief.tsx`, `src/components/WorkReview.tsx`,
`src/components/ParentTaskGuide.tsx`, `src/components/GuidanceStageContent.tsx`,
`src/components/TaskGuidance.tsx`, `src/components/PhotoHelpRequest.tsx`,
`src/lib/reviewBriefExamples.ts`, `src/lib/workReviewBrief.ts`, `day/decision-registry.mjs`,
`storage/student-review-edit.mjs`, `storage/parent-guide-edit.mjs`,
`scripts/parent-guide.mjs`, `assessment/question-guidance.mjs`.

## Действия и роли

Общие компоненты обслуживают обе роли. Новый родительский текст не пересылается
ученику автоматически. Закрытые ответы, полный ход и исходные цитаты сохраняются.
Коррекция explanation у существующего шага сохраняет observation, uploadId,
location, stageId и status. Длина нового пояснения не больше200символов.
Старые вопросы теста без activity также допускают copyOnly-коррекцию только observation: вопрос, источник, модель и ключ неизменны. Старый текст архивируется; неизменные вопрос/activity сохраняют часы диалога.

Parent-guide принимает до100адресных правок через тот же CLI и те же проверки.
Каждая запись имеет отдельную CAS-транзакцию и readback; частичный сбой не
считается успехом всего пакета. Номер внутри листа проверяется по problem.id
своего дня. Отсутствующую в старом guide возможность отправки нельзя добавлять
ради редактуры: прежнее отсутствие hint/reveal сохраняется, удаление существующего
текста запрещено. Учебные источники, попытки, баллы и семейный выбор не меняются.

## Проверки

До исправления тесты воспроизвели повтор и позднюю позицию записи ученика.
Регрессии проверяют обе роли, исходные наблюдения, один вопрос, полные решения,
источники, историю, доступность состояния и отсутствие скрытого ключа у ученика.
UI Kit использует те же компоненты с синтетическим фрагментом. Production CSS
проверяется на узких экранах библиотекой; Computer Use для этой итерации не нужен.

## Согласование

Прямой запрос семьи28.11: исправить остальные разборы, писать просто и кратко,
сначала показывать собственный фрагмент. Это основание для адресной коррекции
данных и выпуска интерфейса без новой попытки или расширения школьного задания.
