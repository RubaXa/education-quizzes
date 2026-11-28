---
id: decision.compact-shared-essay-review-2026-11-28
status: accepted
implementation: implemented
created: 2026-11-28
updated: 2026-11-28
parent: module.reviews.literature-essay-grade6
uses:
  - shared.design.compact-review
  - shared.design.components
  - shared.design.student-review-step
consumers:
  - student
  - parent
  - UI Kit
code:
  - src/components/ReviewChecklist.tsx
  - src/components/ParentEssayExamples.tsx
  - src/components/WorkReview.tsx
sections:
  - основание
  - было--стало
  - действия-и-роли
  - проверки
  - согласование
---

# Короткий чеклист для ребёнка и родителя

## Основание

Родитель28.11 после просмотра iPhone прямо потребовал: оставить в строке иконку
и название, в раскрытии сначала фрагмент ученика, затем коротко объяснение и
совет; дать такой же блок ребёнку и писать простым разговорным языком.
Прежняя граница «весь чеклист только родителю» исправлена в предметном контракте.
Узел `literature.writing`, рёбра выбора и подготовки и существующие карточки сохранены.

## Было → стало

Были11двухстрочных названий с повтором состояния, вводная инструкция и
дублирующий обзор ожиданий. Теперь общий `ReviewChecklist` показывает только
иконку и короткое название; доступное имя сохраняет состояние. В раскрытии
цитата и её место стоят до короткого пояснения и одного совета. Подробный обзор
остаётся совместимым для старых guide без чеклиста. План и примеры сохранены.

Затронуты: `packages/education-presentation/review-checklist.mjs`,
`packages/education-presentation/review-checklist.d.mts`,
`packages/education-presentation/review-content.mjs`,
`packages/education-presentation/review-content.d.mts`,
`packages/education-presentation/literature-essay.mjs`,
`packages/education-presentation/literature-essay.d.mts`,
`src/components/ReviewChecklist.tsx`, `src/components/ReviewChecklist.css`,
`src/components/ParentEssayExamples.tsx`, `src/components/ParentEssayExamples.css`,
`src/components/WorkReview.tsx`, `src/ui-kit/DecisionScenarioCatalog.tsx`,
`src/ui-kit/essayGuideFixture.ts`, `scripts/check-essay-viewport.mjs`,
`storage/student-review-edit.mjs`, `sync/subject-decisions.mjs`.

## Действия и роли

Родитель передаёт выбранные закрытые наблюдения в общий компонент. Ученический
пакет готовится отдельно в `studentFeedback.presentation.checklist`; целый guide,
родительские ответы и внешние примеры в него не копируются. Валидатор ограничивает
поля и объём. Адресная коррекция проверяет точные цитаты по расшифровке тех же фото,
архивирует старое представление, сохраняет оценки, исходники, шаги и историю.
При неизменном вопросе/activity сохраняется и clock диалога; раскрытие локально
и не является ответом или зачётом. Новых Firestore-подписок и путей чтения нет.

## Проверки

Красные тесты воспроизвели повтор подписи в summary и отсутствие публичного
чеклиста. Общий компонент проверяет порядок, доступность и нативное раскрытие;
публичный пакет — запрет закрытых полей и длинных пояснений. Интеграция проверяет
настоящий `WorkReview`, отсутствие ответов/URL родителя и обе роли с production CSS
на320–540px, без Computer Use. `student-review-edit` проверяет чужие и выдуманные
цитаты, сохранение принятых шагов, истории и диалога. Обязательны `specs:generate`,
`check:spec`, `npm run check` и Git hooks.

## Согласование

`direct-request`: родитель28.11.2026 явно поручил сократить интерфейс и язык,
поставить цитату первой и дать тот же блок Пете. Действующее разрешение охватывает
прямой main, выпуск сайта и адресную публикацию данных с обеими проекциями.
