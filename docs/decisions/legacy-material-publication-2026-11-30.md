---
id: decision.legacy-material-publication-2026-11-30
status: accepted
implementation: implemented
created: 2026-11-30
updated: 2026-11-30
parent: module.synchronization.plan-generation
uses:
  - shared.data.firestore
  - module.reviews.method-guided-solutions
consumers:
  - publisher operator
  - parent
  - student
code: []
sections:
  - основание
  - было--стало
  - действия-и-роли
  - проверки
  - согласование
---
# Публикация после старых материалов и правок разбора

## Основание

Прямое поручение30.11: исправить subject=undefined, завершить публикацию истории,
сохранить результаты и проверить обе роли интеграционными тестами без Computer Use.

## Было → стало

`day/material-access.mjs` строит одну строгую семейную проекцию материала:
описательные отсутствующие поля null, происхождение обязательно. `scripts/day.mjs`
повторно использует её вместо необработанных optional свойств из старой страницы.
Глобальный ignoreUndefinedProperties не включается.

Коррекции закрытого guide оставляли старый отпечаток страницы.
`day/plan-guide-reconciliation.mjs` доказывает старый хэш только по истории этих
коррекций. `scripts/reconcile-plan-guides.mjs` выполняет явную owner-scoped
транзакцию и readback; недоказанное требует полного publisher. Нормальный барьер
других дней не ослабляется. `storage/parent-guide-edit.mjs` и общий publisher
отвергают регрессии guide и защищают запись precondition против гонки.

## Действия и роли

Публичные карточки и их общие компоненты прежние. Сохранены исходники, токены,
зачёты, фото, ответы, попытки, закрытые решения и история. В ученическую страницу
не копируется guide. Исходное школьное назначение истории публикуется source-only,
пока точное семейное издание не установлено; новый тест или выполненное чтение
не выдумываются.

## Проверки

`day/material-publication.test.mjs`: строгий Firestore serializer, обе роли,
прежний verified, оценки и ссылки истории. `day/plan-guide-reconciliation.test.mjs`:
точный прежний хэш, ограничения по владельцу, условиям, датам, номерам и вложениям.
`scripts/reconcile-plan-guides.test.mjs`: транзакционный CLI, dry run, сохранность
попыток/ответов/guideEdits, обе роли и безопасный повтор. Существующие тесты
MaterialRequest, полный npm run check и живой адресный readback после публикации.

## Согласование

Прямое разрешение родителя30.11.2026 на исправление ошибки, сохранение прежних
результатов и завершение синхронизации. Отдельные подтверждения файлов не нужны.
