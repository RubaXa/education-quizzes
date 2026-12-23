---
id: decision.live-day-graph-integrity-2026-12-23
status: accepted
implementation: implemented
created: 2026-12-23
updated: 2026-12-23
parent: shared.design
consumers:
  - student
  - parent
  - operator
  - UI Kit
code: []
uses:
  - module.school-diary.day-page
  - module.materials.material-clarification
  - shared.access-and-privacy
sections:
  - основание
  - было--стало
  - действия-и-роли
  - проверки
  - согласование
---
# Целостность живого дня и предметные действия

## Основание

Прямой запрос семьи 23.12 проверить полностью авторизованный живой интерфейс
обеих ролей после синхронизации и исправить все подтверждённые расхождения.

## Было → стало

Три отсутствующие ссылки истории приводили к глобальной ошибке в двух днях.
Связь с исторической страницей должна разрешаться в ученическую страницу того
же ребёнка с подтверждённым владельцем. Новая публикация и readback индекса
проверяют каждую связь и одинаковый список источников обеих ролей. Перед
атомарным выпуском учитываются страницы, подготовленные в том же batch.

Самостоятельный запрос материала показывает исходную запись только в
раскрытии источников. Совпадающая с исходной записью подпись заголовка
не повторяется в AssignmentBrief. Организационное действие определяется
предметным графом и не требует загрузки решения. Учительские URL внешней
платформы доступны как ссылки, а загрузка относится к её результату.

Затронуты `day/placement-integrity.mjs`, `operator/sync-mode-readback.mjs`, `scripts/day.mjs`, `src/DayPage.tsx`, `src/components/AssignmentBrief.css`, `src/components/AssignmentBrief.tsx`, `src/ui-kit/DecisionScenarioCatalog.tsx`.

## Действия и роли

Исходные материалы, попытки, оценки, ролевые разрешения и история доказательств
сохраняются. Оба вида используют одинаковую привязку предметного графа.

## Проверки

`day/placement-integrity.test.mjs`, `operator/sync-mode-readback.test.mjs`,
`src/components/AssignmentBrief.test.tsx`,
`src/DayPage.assignmentQuiz.integration.test.tsx`,
`src/ui-kit/DecisionScenarioCatalog.test.tsx`.
Повторный браузерный проход по живым страницам обеих ролей после выпуска.

## Согласование

Прямое поручение семьи 23.12 завершить живой аудит всех предметов, исправить
расхождения и повторить проверку после обновления интерфейса и заданий.
