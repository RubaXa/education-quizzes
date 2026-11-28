---
id: decision.literature-essay-examples-2026-11-28
status: accepted
implementation: implemented
created: 2026-11-28
updated: 2026-11-28
parent: module.reviews.literature-essay-grade6
uses:
  - module.synchronization.subject-decision-graph
  - shared.design.components
consumers:
  - parent
  - Education operator
  - UI Kit
code:
  - packages/education-presentation/literature-essay.mjs
  - packages/education-presentation/task-presentation.mjs
  - sync/subject-decisions.mjs
  - sync/task-route.mjs
  - src/components/ParentEssayExamples.tsx
  - src/components/ParentTaskGuide.tsx
  - src/ui-kit/decisionScenarioFixtures.ts
  - src/ui-kit/essayGuideFixture.ts
  - src/lib/dayStore.ts
  - scripts/check-essay-viewport.mjs
sections:
  - основание
  - было--стало
  - действия-и-роли
  - проверки
  - согласование
---

# Возрастные ожидания и реальные примеры сочинений

## Основание

Прямой запрос родителя28.11: внести в граф, чего ожидают от сочинения по
литературе6класса; затем добавить родителю реальные интернет-примеры с
разбором структуры для разных тем, перепроверить текущую работу и уточнить
ученическую подсказку структуры. Это смысловая проверка, не усиление строгости.
Первичные основания и границы — [предметный контракт](../modules/reviews/literature-essay-grade6.md).

Затронутые файлы: `packages/education-presentation/literature-essay.mjs`,
`packages/education-presentation/literature-essay.d.mts`,
`packages/education-presentation/task-presentation.mjs`,
`sync/subject-decisions.mjs`, `sync/subject-decisions.d.mts`, `sync/task-route.mjs`,
`src/components/ParentEssayExamples.tsx`, `src/components/ParentEssayExamples.css`,
`src/components/ParentTaskGuide.tsx`, `src/lib/dayStore.ts`,
`src/ui-kit/decisionScenarioFixtures.ts`, `src/ui-kit/essayGuideFixture.ts`,
`scripts/check-essay-viewport.mjs`.

Тот же запрос «доступное доделай, уже присланное не проси» затрагивает
`scripts/submissions.mjs` и `storage/review-readback.mjs`: явный переход от
квитанции материала к первой учебной проверке уже заполненного листа. Прежняя
квитанция сохраняется целиком, повторная отправка фото не требуется. Переход
проверяется `storage/review-readback.test.mjs`; контракт —
[приём и проверка](../modules/reviews/review-criteria-provenance.md#source-promotion).

## Было → стало

Повторное уточнение родителя: обзор шести измерений был слишком похож на справку,
а не на разбор собственного текста. Теперь тот же компонент показывает версию2:
гибкий чеклист смысла и композиции с иконками, причинами и точными фрагментами
по нажатию. При наличии частей можно отдельно рекомендовать развитие аргумента;
состояния «неизвестно» и «не требуется» не превращаются в ошибки. История и зачёты
не меняются. Контракт — [нажимаемый разбор](../modules/reviews/literature-essay-grade6.md#checklist).

Была общая литературная ветка «позиция → эпизод → связь», без возрастного
профиля и реальных образцов в родительском ориентире. Теперь эта же ветка
предлагает профиль6класса с шестью измерениями и жанровыми каркасами.
Профиль выбирается по подтверждённым данным закрытого guide, а не по догадке
о классе. В `ParentTaskGuide` доступны три раскрытия: ожидания с наблюдениями,
структура выбранной темы и реальные примеры с разбором их функций.

Новый `ParentEssayExamples` — секция существующего guide для новой интеракции
с внешними примерами и их происхождением, не альтернативная карточка задания.
Общий валидатор проверяет полноту закрытого пакета при обычной публикации и
адресной коррекции. Грамотность не подменяет мысль; школьная отметка, лишние
цитаты и норматив объёма автоматически не назначаются.

## Действия и роли

Используются `subject:literature.writing`, `choose:literature.writing`,
`prepare:literature.writing` и существующий `written-response`.
Родитель видит полные закрытые наблюдения и открывает источник примера по ссылке.
Примеры свёрнуты, но приватность обеспечивается защищённым хранилищем и
проекцией, а не этим сворачиванием. Для ученика готовится отдельная короткая
подсказка функций частей без готового тезиса/ключа. Никакая ссылка или локальный
переход не засчитывают работу. Оригиналы, история, зачёты и ID этапов сохраняются.

## Проверки

Красная регрессия воспроизвела отсутствие возрастного профиля в существующем
маршруте. `sync/subject-decisions.test.mjs` проверяет профиль и отсутствие новой
обязанности в организационном действии.
`packages/education-presentation/literature-essay.test.mjs` проверяет покрытие
шести измерений, происхождение, жанры, HTTPS, границы примеров, выбор профиля
из реального event route и отсутствие закрытых данных в ученической помощи.
`src/components/ParentEssayExamples.test.tsx` раскрывает настоящий компонент,
проверяет источники и совместимость прежних данных.
`scripts/check-essay-viewport.test.mjs` запускает production CSS и реальные
компоненты для обеих ролей на320/375/390/430/540px, в светлой и тёмной теме;
проверяет клавиатуру, геометрию и отсутствие приватных ссылок в DOM ученика.
Обязательные проверки: `specs:generate`, `check:spec`, `npm run check`, hooks.
Адресная семейная публикация и её readback подтверждаются отдельно от этих тестов.

## Согласование

`direct-request`: родитель28.11.2026 прямо поручил добавить возрастные ожидания,
реальные примеры и их структуры в родительский раздел, обновить граф, выполнить
перепроверку и уточнить подсказку ученику. Повторное согласование файлов не нужно.
Разрешение выпуска действует по принятому порядку прямого main и `publish:pages`.
