---
id: decision.consistent-subject-headers-2026-11-29
status: accepted
implementation: implemented
created: 2026-11-29
updated: 2026-11-29
parent: shared.design
uses:
  - shared.design.components
  - shared.design.statuses
  - shared.design.ui-kit
  - module.school-diary.day-page
consumers:
  - parent
  - student
  - frontend developer
code: []
sections:
  - основание
  - было--стало
  - действия-и-роли
  - проверки
  - согласование
---

# Одна шапка предмета без отдельных исключений

## Основание

Прямой запрос29.11: иконка спецкурса занимает целую строку, имя повторено ниже,
у математики нет иконки, карточки тяжёлые; нужен независимый дизайнерский аудит,
единые правила цвета/иконок и стабильное размещение. Read-only агент-дизайнер
проверил текущие экраны и первичные руководства. [Основания и выводы](../research/subject-header-design-2026-11-29.md).

Корень дефекта — действующий контракт mobile-card-headings с обязательной
отдельной строкой статуса и каскад .has-numbered-sheet, скрывающий предметную
иконку. Эти правила заменяются в источнике. Узел view.component и существующие
рёбра view.component:publish → publish:review остаются; новый предметный граф или
специальная карточка спецкурса не создаются.

## Было → стало

DayPage использует один SubjectHeader для всех предметов, состояний и ролей.
SubjectIcon использует Lucide и уже принятую идентичность предметов. Иконка,
название, контекстный знак и раскрытие имеют постоянные места. Пояснение optional
стоит рядом с названием; родительский переключатель — в строке метрик. Два тапа
не объединяются. Без метрик/родительского действия второй строки нет.

Поверхность предметной секции нейтральна во всех состояниях; тонкий контур,
небольшой радиус, без тени и большой цветной заливки. Цвет статуса и цвет среднего
остаются независимыми. Заголовок650, размер17px; зона касания44px не уменьшается.
Раскрытые материалы относятся к телу, не меняют сетку шапки.

В контексте предмета общий contextualAssignmentTitle снимает только известный
ведущий префикс с разделителем. «Спецкурс · ДЗ-11: три задачи на движение» становится
«ДЗ-11: три задачи на движение». Исходное title, учительская запись и доступное
имя сохраняются. Слова внутри темы/условия не вырезаются.

## Действия и роли

Источник → ViewModel → SubjectHeader → ProblemGroup → прежние карточки и разборы.
Оценки, роли, история, источники, критерии, обязательность, ID и права прежние.
Все действия остаются: раскрытие, объяснение, выбор семьи, прогноз среднего,
оригиналы и сдача. Новый общий компонент не читает Firestore. UI Kit импортирует
его же и существующий SubjectRequirementSwitch с локальным callback.

## Проверки

Красная интеграция фиксирует отсутствие общего заголовка. Регрессии проверяют
отдельный тап optional/переключателя, пустую строку, точное сокращение только
префикса и сохранение raw source. Production CSS320/390/540px: координаты
иконки/title/chevron до/после ready/waiting/complete/needs-fix, раскрытия и смены
роли; нейтральный фон,44px-контролы, отсутствие горизонтального переполнения.
Полный Shell/DayPage на той же сохранённой работе показан обеим ролям. Полный
npm check, граф и штатный выпуск сайта обязательны.

## Согласование

Текущий запрос прямо разрешает эти исправления и независимого дизайнера-агента.
Рекомендации руководств — обоснование наших локальных токенов, не обещание
нативного UIKit/SwiftUI и не причина менять учебную модель.

Затронутые файлы реализации:

- `scripts/check-problem-variant-viewport.mjs`
- `scripts/check-status-details-viewport.mjs`
- `src/DayPage.css`
- `src/DayPage.tsx`
- `src/UiKit.tsx`
- `src/WeekendMathSlot.tsx`
- `src/components/GradeAverage.css`
- `src/components/GradeAverage.tsx`
- `src/components/HomeworkOverview.tsx`
- `src/components/ProblemGroup.css`
- `src/components/ProblemGroup.tsx`
- `src/components/SubjectHeader.css`
- `src/components/SubjectHeader.tsx`
- `src/components/SubjectIcon.css`
- `src/components/SubjectIcon.tsx`
- `src/components/SubjectRequirementSwitch.tsx`
- `src/education-design-tokens.css`
- `src/lib/assignmentPresentation.ts`
- `src/ui-kit/SubjectHeaderExample.tsx`

Декоративная отметка всех пятёрок GradeAverage использует Sparkles из того же
Lucide; значение, пороги, allFives и доступный смысл не меняются. Геометрическая
регрессия также включает processing и сравнение одинаковых слотов между ролями.
