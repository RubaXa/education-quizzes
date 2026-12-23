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
не повторяется в AssignmentBrief, включая различие регистра и типографики.
Информационная плашка отсутствующего учебника не выводится, если граф
подтвердил организационное или внешнее платформенное действие. Организационное действие определяется
предметным графом и не требует загрузки решения. Учительские URL внешней
платформы доступны как ссылки, а загрузка относится к её результату.

Затронуты `day/placement-integrity.mjs`, `operator/sync-mode-readback.mjs`, `scripts/day.mjs`, `src/DayPage.tsx`, `src/components/AssignmentBrief.css`, `src/components/AssignmentBrief.tsx`, `src/ui-kit/DecisionScenarioCatalog.tsx`.

Полученный материал с собственными ответами проходит частичную учебную
проверку в том же режиме review; открытый запрос не скрывает её и не требует
повторить полученные страницы. Два прохода, точные исходные файлы, критерии,
пометки и сопоставление источников проверяются по фактическим данным. Квитанция
источника при ранее распознанной работе не завершает граф. Наблюдения, качество
и граница проверки объединяются в закрытом раскрытии источников, основной
уровень остаётся коротким действием без повторного заголовка статуса. Установленная
квитанция может быть дополнена первой проверкой по CAS и общим валидаторам.

Затронуты `operator/sync-mode-agent.mjs`, `operator/sync-mode-execution.mjs`, `operator/sync-mode-readback.mjs`, `scripts/submissions.mjs`, `src/components/MaterialRequest.tsx`, `src/lib/dayStore.ts`, `src/lib/materialRequest.ts`, `storage/review-projection.mjs`.

После подтверждения материала на другом дне точный адрес его задания
остаётся видимым внутри разрешённого запроса. Издатель и МЭШ-readback
подтверждают владельца, целевой task и сохранённые оригиналы обеих дат.
Затронуты `src/components/AssignmentUnits.tsx`, `src/components/MaterialRequest.tsx`,
`day/placement-integrity.mjs`, `scripts/day.mjs`, `operator/sync-mode-readback.mjs`,
`storage/task-presentation-edit.mjs`. Адресный CAS-разрешитель требует явный
переход open → resolved, обе проекции, подходящие сохранённые оригиналы и
ссылку на точное другое назначение; прежняя оценка не меняется.

## Действия и роли

Исходные материалы, попытки, оценки, ролевые разрешения и история доказательств
сохраняются. Оба вида используют одинаковую привязку предметного графа.

## Проверки

`day/placement-integrity.test.mjs`, `operator/sync-mode-readback.test.mjs`,
`src/components/AssignmentBrief.test.tsx`,
`src/DayPage.assignmentQuiz.integration.test.tsx`,
`src/ui-kit/DecisionScenarioCatalog.test.tsx`, `src/lib/materialRequest.test.ts`,
`storage/review-projection.test.mjs`, `operator/sync-mode-integration.test.mjs`.
Повторный браузерный проход по живым страницам обеих ролей после выпуска.

## Согласование

Прямое поручение семьи 23.12 завершить живой аудит всех предметов, исправить
расхождения и повторить проверку после обновления интерфейса и заданий.
