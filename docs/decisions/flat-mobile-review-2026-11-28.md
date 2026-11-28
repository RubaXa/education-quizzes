---
id: decision.flat-mobile-review-2026-11-28
status: accepted
implementation: implemented
created: 2026-11-28
updated: 2026-11-28
parent: shared.design.compact-review
uses:
  - module.reviews.marked-work-sheet
  - shared.design.student-review-step
consumers:
  - student
  - parent
  - UI Kit
code:
  - src/components/WorkReview.tsx
  - src/components/WrittenReviewSheet.tsx
  - src/components/WrittenReviewSheet.css
  - src/components/ReviewBrief.tsx
sections:
  - основание
  - было--стало
  - действия-и-роли
  - проверки
  - согласование
---

# Один экран разбора без вложенных карточек

## Основание

После просмотра реального iPhone семья28.11 потребовала убрать вложенные рамки,
дубли заголовков и пояснений. Первый уровень: три строки работы, короткое
подтверждение и один вопрос. [Основания выбора](../research/flat-mobile-review-2026-11-28.md).
Выбраны review:support → support:component и прежние WorkReview, ReviewBrief,
WrittenReviewSheet. Новая предметная карточка не создаётся.

## Было → стало

Внутри карточки задания стояли рамки разбора и листа; несколько заголовков,
большие вкладки и легенда занимали больше места, чем запись. Теперь внутренние
слои прозрачные, секции разделены интервалами и линиями. Inline-лист показывает
саму запись; оригинал, сведения о записи и история доступны отдельно.
Подсказка и метаданные раскрываются по запросу. Вопрос и отправка остаются видимы.

Затронуты `src/components/WorkReview.tsx`, `src/components/WorkReview.css`,
`src/components/ReviewBrief.tsx`, `src/components/ReviewBrief.css`,
`src/components/WrittenReviewSheet.tsx`, `src/components/WrittenReviewSheet.css`,
`src/components/ReviewConversation.tsx`, `src/components/ReviewActivity.tsx`,
`src/components/ReviewActivity.css`, `src/components/ParentTaskGuide.css`,
`src/components/ReviewBriefShowcase.tsx`, `src/lib/reviewBriefExamples.ts`,
`day/decision-registry.mjs`, `scripts/check-flat-review-viewport.mjs`, `scripts/check-review-brief-viewport.mjs`.
Регрессии: `scripts/check-flat-review-viewport.test.mjs`,
`src/components/WorkReview.compact.test.tsx`, `src/components/ReviewBrief.test.tsx`,
`src/components/WrittenReviewSheet.test.tsx`.

## Действия и роли

Только WorkReview выбирает плоскую композицию общих компонентов. Отдельные
результаты тестов сохраняют свою оболочку. Родительские раскрытия внутри задания
также используют линии вместо следующих рамок. Полный закрытый ход не переносится
ученику. Прежние комментарии, исходные фото, история, выбор попытки, клавиатура,
ручное сворачивание, текущий вопрос и отправка остаются доступны.

Основной текст16px, touch44px, одна колонка. Не применяются clamp, скрытая
прокрутка, уменьшение шрифта ради высоты или ограничение числа исходных строк.
Короткий авторский фрагмент проверяется как выбранный материал; длинный исходник
сохраняется целиком. При увеличении текста разрешён вертикальный рост.

## Проверки

До правки воспроизводится высота предыдущего реального примера и лишние
заголовки. После — обе роли с production CSS на320/375/390/430px, клавиатура,
оригиналы, пометки, история и отправка. Для трёх строк на390×844px подтверждение,
вопрос, поле и основные кнопки должны быть на первом экране с запасом для
оболочки. Проверяются и200%текст, длинная работа, светлая/тёмная темы: без
горизонтальной прокрутки и потери текста. Computer Use не используется.

## Согласование

Прямое поручение семьи28.11: убрать вложенные рамки и повторы, оставить
основной разбор на одном экране и подробности по нажатию. Изменение не создаёт
новую попытку, оценку или школьное требование.

Внутри WorkReview повторный заголовок и статус не занимают первый уровень;
точное название, статус проверки и метаданные сохранены в «О проверке».
Название и статус самого задания остаются в его внешнем заголовке.
