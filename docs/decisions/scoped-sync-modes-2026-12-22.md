---
id: decision.scoped-sync-modes-2026-12-22
status: accepted
implementation: partial
created: 2026-12-22
updated: 2026-12-22
parent: module.synchronization.execution-artifact
uses:
  - service.operator-cli
  - module.synchronization.task-routing
consumers:
  - EducationSync operator
code:
  - day/build.mjs
  - day/dashboard-index.mjs
  - diary/attachments.mjs
  - diary/schedule-snapshots.mjs
  - operator/sync-mode-agent.mjs
  - operator/sync-mode-dispatch.mjs
  - operator/sync-mode-execution.mjs
  - operator/sync-mode-originals.mjs
  - operator/sync-mode-readback.mjs
  - operator/sync-mode-schedule-publish.mjs
  - operator/sync-mode-screening.mjs
  - operator/sync-modes.mjs
  - packages/telegram-notifications/application/education-event-routing.mjs
  - packages/telegram-notifications/application/education-sync-dispatcher.mjs
  - scripts/audio-library.mjs
  - scripts/day.mjs
  - scripts/education-sync-dispatch.mjs
  - scripts/education.mjs
  - scripts/lib/admin-firebase.mjs
  - scripts/lib/emulator-project.mjs
  - scripts/quiz.mjs
  - scripts/storage.mjs
  - scripts/submissions.mjs
  - scripts/sync-inbox.mjs
  - scripts/sync-mode.mjs
  - scripts/sync-project.mjs
  - src/DayDashboard.tsx
  - src/DayPage.tsx
  - src/lib/dayDashboardStore.ts
  - storage/material-pages.mjs
  - storage/textbook-catalog.mjs
  - storage/source-similarity-publication.mjs
  - sync/dispatch-fence.mjs
  - sync/event-task-export.mjs
  - sync/job-queue.mjs
  - sync/queue-evidence.mjs
sections:
  - основание
  - было--стало
  - действия-и-роли
  - проверки
  - граница-новых-попыток
  - согласование
---
# Раздельный запуск EducationSync

## Основание

Родитель 22.12 потребовал два явных режима, детерминированный граф, проверку
каждого результата и отсутствие необходимости вручную возвращать агента к пропускам.

## Было → стало

Прежний смешанный 42-дневный рецепт заменяется для EducationSync двумя явными
режимами. Mesh фиксирует 14 дат и публикует расписание отдельно от ДЗ, не меняя
журнал оценок. Review фиксирует адресные версии новых работ и тестов. Сначала
инвентаризация всех предметов, затем разметка всех исходников и материалов,
затем граф продуктов, нативные операции и независимый readback. Ранее выпущенные
операции сохраняют совместимость. Диспетчер использует requiredModes и серверный
claim, перед закрытием поколения проверяет квитанции режима.

## Действия и роли

Автоматический driver сам вызывает эпемерный Codex CLI с read-only sandbox,
группирует только незакрытые пакеты по владельцу/стадии и принимает JSON.
Код проверяет покрытие, связь с владельцем, зависимость, применимость и выполняет
разрешённые нативные операции. Повторные квитанции и ранее проверенные планы
переиспользуются. Неизвестный исходник или ошибка остаётся конкретным открытым
узлом, остальные ветви продолжаются. Все файлы и агентские пакеты в .local.

## Проверки

Регрессии operator/sync-modes.test.mjs, operator/sync-mode-screening.test.mjs,
operator/sync-mode-integration.test.mjs, operator/sync-mode-readback.test.mjs и
operator/sync-mode-emulator.test.mjs проверяют стадии, повтор, покрытие и
публикацию в локальном demo Firestore; Auth Emulator проверяет доступ обеих ролей.
В src/DayPage.tsx воспроизведено скрытие списка правок родителя при learning-route;
реальный consumer использует существующий WorkReview. Тест страницы дня
раскрывает карточку в обеих ролях. До исправления тест родителя падал.
Шесть эмуляторных сценариев подтверждают 14 дат, две предметные карточки,
контекстную загрузку, полный развёрнутый ответ с рубрикой и сравнением источников,
привязку замороженного поколения и отказ устаревшему claim. Настоящий Codex
также прошёл отдельный синтетический скрининг английского задания. Реальные
семейные источники, их внешние хранилища и все комбинации продуктов остаются
отдельной проверкой поведения на конкретных данных. При полном регрессионном
прогоне под конкурирующей нагрузкой превышались внешние лимиты тестовых
процессов каталога UI Kit, календаря и запуска worker. Увеличены только
бюджеты ожидания тестового harness; проверяемая геометрия, ролевые данные,
внутренний startup deadline и все assertions сохранены.

## Граница новых попыток

При реальном первичном запуске выявлено 91 отправленное задание-тест, 90 из них
предшествовали последней подтверждённой работе 20 декабря. Перед началом нового
режима явно фиксируется граница `--since`; она сохраняется только по успешному
запуску. Старые входы не считаются проверенными по новой политике. Открытые
вопросы, загруженные фото и замороженные события остаются в текущей области.

В живом запуске сохранение старых активных выходных слотов вне двухнедельной
области проверяется отдельной неизменяемой частью индекса; новый план не
перезаписывает её. Нативные операции подготовки страниц используют подтверждённый
каталог и не готовят ненужные изображения. При проверке новой попытки история
цепочки и проверенные оригиналы предоставляются до генерации продолжения;
точные идентификаторы критериев обязательны в двух проходах. Публикация теста
из режима требует обе ролевые записи, ключ и предпросмотр с readback.

При смене checkout карта страниц берётся из того же активного рабочего
каталога, в который её записывает исполнитель. Простая отметка МЭШ
«Без ДЗ» проходит машинный скрининг до публикации; полное покрытие и
совпадение обеих ролевых проекций проверяются отдельно после публикации.

## Согласование

Прямой запрос родителя 22.12.2026 на реализацию обоих режимов и машинную проверку.
