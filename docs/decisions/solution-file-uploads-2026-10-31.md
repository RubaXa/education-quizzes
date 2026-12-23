---
id: decision.solution-file-uploads-2026-10-31
status: accepted
implementation: implemented
created: 2026-10-31
updated: 2026-10-31
consumers:
  - student
  - parent
  - developer
code: []
parent: shared.media-storage
uses:
  - shared.design.components
  - module.materials.storage-privacy
sections:
  - основание
  - было--стало
  - действия-и-роли
  - проверки
  - согласование
---
# Файлы решений вместо ограничения фотографиями

## Основание

Прямой запрос31.10.2026: принимать PDF, DOCX, Excel, текстовые и другие файлы задач и решений;
называть действие «Загрузить решение», показывать соответствующий типу значок.

## Было → стало

Выбор image/*, клиентский MIME-список, серверная сигнатура и Rules допускали только фото;
документ попадал бы в компонент изображения. Теперь единый перечень поддерживает фото,
PDF, Office/OpenDocument, RTF, TXT, CSV и MD, сохраняя имя, исходные байты и расширение.
Контрол использует скрепку; карточка решения — нейтральную подпись. Документ показывает
значок типа, расширение, имя и ссылку на оригинал. Фото сохраняет просмотр снимка.
Обычная карточка дня также предлагает «Загрузить решение» и называет документ файлом/работой в передаче и ожидании. Уточнение материала использует нейтральное название файла.
UI Kit принимает реальные локальные документы и не заменяет их условной картинкой.

## Действия и роли

Смешанный выбор создаёт отдельную заявку для каждого файла. Сохраняются роли, family/child/task,
актуальная ревизия, устройство, SHA-256, лимит25МБ и атомарное событие. Исходное имя ограничено160символами
и не влияет на путь или права. Повтор/удаление и переход локальная заявка → сохранённый файл
сохраняют тот же uploadId. Родитель просматривает, ученик загружает. Учебная проверка остаётся
отдельным действием; техническая передача не меняет оценку или учебный статус.

Изменённые файлы:
- `src/DayPage.tsx`
- `src/UiKit.tsx`
- `src/WeekendMathSlot.tsx`
- `src/components/ArtifactAvatar.tsx`
- `src/components/LinkedWorkPhotos.tsx`
- `src/components/PhotoUploadControl.tsx`
- `src/components/ProblemCard.tsx`
- `src/components/WorkPhotoGallery.tsx`
- `src/lib/dayStore.ts`
- `src/lib/photoOutbox.ts`
- `storage/direct-upload.mjs`
- `scripts/check-solution-file-rules.mjs`
- `src/components/WorkFilePreview.css`
- `src/components/WorkFilePreview.tsx`
- `storage/work-file-types.mjs`
- `storage/work-file-validation.mjs`
- `src/components/WorkReview.tsx`
- `src/lib/materialRequest.ts`
- `firestore.rules`
- `rules-test-fixtures/photo-upload-suite.mjs`

## Проверки

Исходный дефект воспроизведён пятью красными проверками выбора и серверного допуска PDF/TXT/CSV/RTF.
Проверки форматов охватывают MIME/расширение, сигнатуру и хэш, структуру Office/ODF,
отказ бинарному тексту, неподдерживаемому ZIP и превышению ограничений. Реальные компоненты
проверяют смешанный выбор, имя и значки, открытие/закрытие локального и сохранённого документа,
сохранение выбора при передаче, повтор и удаление. Прежний просмотр фото и ролевые ограничения
проверяются существующими интеграциями. Playwright проверяет320/390/540px и обе роли.
Rules evaluator проверяет синтетические случаи новых MIME и отрицательные сценарии прав.
Штатный npm run check остаётся барьером интеграции; выпуск Rules, worker и PWA подтверждается отдельно.

## Согласование

Прямой запрос пользователя31.10.2026 разрешает исправление в указанных пределах.
Состояние implemented описывает исходники; фактический rollout фиксируется отдельными квитанциями.

### Уточнение 23.12.2026: произвольный исходный артефакт

По прямому требованию родителя выбор файла не ограничивается фотографией или
заранее определённым форматом. Известные форматы сохраняют текущие MIME и
проверки сигнатур. Другой файл архивируется как application/octet-stream
с техническим расширением .bin и исходным именем. Воркер проверяет владельца,
ревизию, размер и SHA-256. Непризнанный файл показывается общей иконкой и
ссылкой скачивания оригинала, без исполнения и встроенного активного просмотра.
Содержимое классифицируется после получения; неподтверждённый формат,
отсутствие декодера или недостаток содержания остаются явным пробелом проверки.
Оригиналы не заменяются результатом распознавания и не преобразуются в фото.
Правила прежней роли и размера сохраняются.

Затронуты `storage/work-file-types.mjs`, `storage/work-file-validation.mjs`,
`src/components/PhotoUploadControl.tsx`, `src/components/WorkFilePreview.tsx`,
`src/lib/dayStore.ts`, `src/UiKit.tsx`, `operator/sync-mode-originals.mjs`,
`operator/sync-mode-screening.mjs`, `operator/sync-mode-agent.mjs`,
`firestore.rules`.
Проверки: `storage/work-file-types.test.mjs`, `storage/work-file-validation.test.mjs`,
`scripts/firestore-rules-help-emulator.test.mjs`, `operator/sync-mode-integration.test.mjs`,
`src/UiKit.test.tsx`. Необходим отдельный выпуск Rules, worker и PWA.
