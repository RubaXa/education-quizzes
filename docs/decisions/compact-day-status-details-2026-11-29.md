---
id: decision.compact-day-status-details-2026-11-29
status: accepted
implementation: implemented
created: 2026-11-29
updated: 2026-11-29
parent: shared.design.statuses
uses:
  - module.school-diary.day-page
  - shared.design
  - shared.design.ui-kit
consumers:
  - student
  - parent
  - UI Kit
code:
  - src/components/StatusDetails.tsx
sections:
  - основание
  - было--стало
  - действия-и-роли
  - проверки
  - согласование
---

# Компактный день и статусы по нажатию

## Основание

Прямой запрос29.11: на полном iPhone почти весь первый экран занимают шапка и
служебные тексты. Уменьшить их, проверить все компоненты, повторяющиеся статусы
показывать значками с деталями по нажатию. Предыдущая коррекция лишь заголовков
номеров не решала плотность реального маршрута.

Выбран существующий узел `view.component`, рёбра `view.component:publish` → `publish:review` сквозного
графа: Shell → DayPage → ProblemGroup → ProblemCard → WorkReview. Данные,
критерии, статусы и модель результата остаются прежними; меняются общая оболочка
и представление. `StatusDetails` дополняет канонический `StatusIcon`, не создаёт
другой вид задачи и не вычисляет учебный результат.

## Было → стало

Шапка телефона компактнее по вертикали. Заголовок дня содержит название, дату и
число оставшихся действий; роль, дата снимка, оговорка об отдельных сроках,
прежние notices/parentNotes, изменения и дословные source notices доступны
через один информационный значок. Вкладки и все адресные переходы сохраняются.
Дублирующий заголовок «По предметам» убран: названия предметов уже служат секциями.

Статус предмета, листа, варианта, номера, упражнения, проверки, результата без
чисел и материала использует общий StatusDetails: иконка, необязательное число,
точное доступное имя и popup. Название, условие, дата, баллы, количество, следующий
вопрос, текст ошибки, действие повтора и содержательное заключение не заменяются
абстрактным знаком. Сводка не повторяет заключение и метаданные ещё одной строкой.

Полный аудит потребителей — [матрица](../audits/status-density-2026-11-29.md).

## Действия и роли

Нажатие значка не открывает/закрывает задание, не отправляет ответ, не теряет
черновик и не вызывает новый запрос. Escape закрывает пояснение, фокус возвращается
к значку. Сохраняются роли, история, исходники, фото, переключатели обязательности,
раздельные состояния приёма/проверки/ошибки и родительское происхождение.
Никаких новых Firestore-чтений и изменений семейных результатов.

## Проверки

Регрессия точного пояснения по нажатию/клавиатуре, сохранения закрытого задания и
черновика. Реальные DayPage обеих ролей и UI Kit; production CSS320/390/540px,
полный Shell/DayPage с сохранённой работой, высота первого служебного блока,
отсутствие переполнения и44px-цели. Полный npm check перед выпуском.

## Согласование

Прямое поручение пользователя29.11 разрешает уплотнение шапки/служебных блоков и
переход от повторяющихся текстов статуса к интерактивному значку. Выпуск действует
по ранее данному разрешению, без отдельного PR или нового интерфейса задачи.

Затронутые файлы реализации:

- `scripts/check-status-details-viewport.mjs`
- `src/App.css`
- `src/DayDashboard.css`
- `src/DayDashboard.tsx`
- `src/DayPage.css`
- `src/DayPage.tsx`
- `src/UiKit.tsx`
- `src/components/AssignmentUnits.tsx`
- `src/components/FamilyAccessCards.tsx`
- `src/components/FamilyLibrary.tsx`
- `src/components/HomeworkOverview.tsx`
- `src/components/MaterialRequest.tsx`
- `src/components/ParentHome.css`
- `src/components/ParentHome.tsx`
- `src/components/ParentTaskGuide.tsx`
- `src/components/PhotoHelpPanel.tsx`
- `src/components/PhotoHelpRequest.tsx`
- `src/components/PracticeVariantStatus.tsx`
- `src/components/ProblemCard.css`
- `src/components/ProblemCard.tsx`
- `src/components/ProblemGroup.css`
- `src/components/ProblemGroup.tsx`
- `src/components/QuizCard.tsx`
- `src/components/ReviewBrief.tsx`
- `src/components/ReviewConversation.tsx`
- `src/components/StageAssessment.tsx`
- `src/components/StatusDetails.css`
- `src/components/StatusDetails.tsx`
- `src/components/SubjectRequirementSwitch.tsx`
- `src/components/TaskDisclosure.css`
- `src/components/TaskDisclosure.tsx`
- `src/components/WorkReview.tsx`
- `src/components/ui/result.css`
- `src/components/ui/result.tsx`

Регрессия основного библиотечного viewport обновлена для доступного статуса
очереди, а не для текстовой подписи: `scripts/check-flat-review-viewport.mjs`.
Базовая версияa3943d4 воспроизводит первый предмет на624px; текущая —182px
при390×844. Ограничение геометрии проверено на полном Shell/DayPage обеих ролей.

Сводка файлов также использует StatusDetails: `src/components/WorkPhotoGallery.tsx`.
Число файлов/проверенных фото видно, фазы и причины доступны по касанию;
повторная нижняя строка убрана. Открытие, выбор, удаление, передача, повтор и
время оригинала сохраняются через ту же WorkPhotoGallery.

В открытом нумерованном предмете сводка листа заменяет повтор того же числа
в заголовке предмета. В свёрнутом предмете сводка остаётся в заголовке.
Тумблер обязательности и школьный средний сохраняются отдельно.
