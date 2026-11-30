---
id: service.telegram-bot
status: accepted
implementation: partial
created: 2026-10-16
updated: 2026-10-19
consumers:
  - "Telegram service implementer"
  - "bot operator"
  - "parents and guardians"
code:
  - "packages/telegram-notifications/adapters/runtime.mjs"
  - "scripts/telegram-bot.mjs"
parent: product.education
uses:
  - shared.toolchain
  - shared.server-runtime
  - service.telegram-bot.ports-and-events
  - service.telegram-bot.firestore
  - service.telegram-bot.mesh
  - service.telegram-bot.identity-and-linking
  - service.telegram-bot.event-ledger-outbox
  - service.telegram-bot.delivery
  - service.telegram-bot.work-history
  - service.telegram-bot.operations
  - service.telegram-bot.education-sync-dispatch
  - service.telegram-bot.daily-brief
sections:
  - назначение
  - границы-и-инварианты
  - контекст-и-поток
  - карта-модулей
  - порты-ядра
  - контракты-данных
  - расширение-без-перестройки-ядра
  - порядок-реализации-и-состояние
  - решения-ожидающие-подтвержденияпроверки
---
# Архитектура сервиса уведомлений `@agi_edu_bot`

**Статус:** частично реализован и запущен на согласованном Mac: account registry, локальная подтверждённая привязка, stop, deterministic event pipeline и Telegram outbox. Backend подготовлен к единому `educationEvents` ingress для клиентских действий и МЭШ; producers/rules/indexes и постоянный release ещё требуют совместной проверки. Исторические Firestore source coordinators не запускаются production runtime; адресные reads происходят по event `sourceRef`, а bounded compatibility pollers временно покрывают старые клиенты. Исторические технические Firestore→Telegram и МЭШ→Telegram пробы завершены `sent` с readback; это не доказывает полноту новой миграции. См. [аудит и границы](../../audits/server-core-review-2026-10-17.md) и [контракт очереди](../../modules/synchronization/event-queue.md). Web linking UI, team routing и hosted alerting отсутствуют. Семейная durable группировка30/60с реализована в compact digest increment; статус выпуска — в [решении](../../decisions/telegram-compact-digest-2026-10-18.md).
**Владелец:** отдельный Node.js worker в Education.
**Бизнес-контракт и решения интервью:** [спецификация сервиса](petr-private:docs/product/agi-edu-bot-service-spec.md).

## Назначение

Сервис детерминированно обнаруживает подтверждённые изменения в источниках Education, связывает их с семьёй и ребёнком, сохраняет событие и доставляет родителям и команде структурированные Telegram-сообщения. LLM не участвует в обнаружении, классификации, маршрутизации или отправке. Сервис не изменяет учебные данные. По подтверждённому изменению МЭШ отдельный [диспетчер EducationSync](education-sync-dispatch.md) ставит запрос существующему общему workflow; педагогические решения остаются за ним.

Этот документ — корневой архитектурный контракт. Он фиксирует устойчивые границы, правила зависимостей и точки расширения; подробности принадлежат дочерним спецификациям. Дочерний документ может иметь собственные подмодули. Поддерживать этот файл короче 700 строк; предпочтительный размер — до 300.

## Границы и инварианты

Ежедневная сводка07:00/21:00 — [отдельный операторский вход](daily-brief.md):
Education готовит краткую проекцию по доказательствам; постоянный worker сохраняет
прежнее детерминированное обнаружение, маршрутизацию и доставку без LLM.

- Сервис является отдельным worker-процессом, а не частью PWA или браузерного клиента.
- Доменное ядро не импортирует grammY, Firestore SDK, МЭШ-клиент, Firebase Admin или переменные окружения.
- Все внешние взаимодействия проходят через объявленные порты; адаптеры переводят внешние данные в контракт ядра.
- Неизвестные, неполные или неподтверждённые данные не превращаются в событие удаления, оценки или завершения.
- События идентифицируются устойчивым ключом источника и ревизии; повторный сигнал не создаёт повторную доставку.
- Сначала сохраняется событие и задание доставки, затем выполняется отправка. Ошибка Telegram не теряет подтверждённое событие.
- Получатель определяется только через проверенную связь Telegram account → семья → роль/ребёнок. Имя, username и текст источника не являются доказательством доступа.
- Первая версия уведомляет родителей/опекунов и команду Education. Прямой канал ребёнку и действия из сообщений остаются за границей. Запуск EducationSync разрешён прямым решением пользователя19.10 и вынесен в отдельный диспетчер; LLM не участвует в обнаружении или доставке уведомления.
- Начальный снимок источника задаёт базовую точку и не рассылается как история.
- Число семей и детей не ограничивается списком в конфигурации. Authoritative registry автоматически добавляет/снимает внутренние единицы наблюдения без restart; pagination и concurrency — техническое управление нагрузкой, не фильтр пользователей.
- Учебные документы остаются источником истины; реестр Telegram, события и outbox — отдельные служебные данные.

## Контекст и поток

```mermaid
flowchart LR
  TG[Telegram Bot API] <--> TGA[Telegram adapter]
  MESH[МЭШ / mesh-diary] --> MA[МЭШ HTTP poller]
  CLIENT[Клиентские действия] --> Q[educationEvents queue]
  MA --> Q
  FS[Firestore] <--> FA[Targeted source reads]
  TGA --> APP[Application services]
  Q --> APP
  FA --> APP
  APP --> CORE[Domain: links, events, routing]
  CORE --> PORTS[Ports]
  PORTS --> FA
  PORTS --> TGA
  CORE --> OUTBOX[Event ledger + delivery outbox]
  OUTBOX --> APP
```

Поток изменения:

1. Клиентское действие или проверенный МЭШ delta фиксируется как durable event с устойчивым ID.
2. Единый queue consumer захватывает event lease и проверяет envelope/version.
3. Handler читает точный Firestore source по `sourceRef` и выполняет типизированные fanout-фазы.
4. Event ledger атомарно фиксирует уведомление по idempotency key и создаёт delivery jobs.
5. Router выбирает только активные, подтверждённые связи и получателей.
6. Renderer создаёт структурированный текст из события и безопасного контекста.
7. Telegram adapter отправляет части сообщения; результат и попытки записываются в outbox.

Сигналы Firebase могут дублироваться и приходить не по порядку. Адаптер обязан читать актуальный документ/ревизию, не считать сигнал самодостаточным содержимым. МЭШ подключается через полный валидный снимок и diff; только успешный полный снимок может продвинуть baseline.

## Карта модулей

| Модуль | Ответственность | Спецификация |
|---|---|---|
| Domain contracts и порты | Типы, идентичность события, версии контрактов, интерфейсы ядра | [Порты и события](ports-and-events.md) |
| Firebase source adapter | Наблюдение Firestore, проверка владения, преобразование snapshot в observation | [Адаптер Firestore](adapters/firestore.md) |
| МЭШ source adapter | Плановый опрос, полный снимок, нормализация и безопасный diff | [Адаптер МЭШ](adapters/mesh.md) |
| Telegram identity/linking | Регистрация аккаунта, одноразовая привязка, отключение и реестр доступа | [Идентичность и привязка](identity-and-linking.md) |
| Event ledger и delivery outbox | Идемпотентность, устойчивые события, очередь, повторы, восстановление | [Журнал и outbox](event-ledger-outbox.md) |
| Routing, rendering, delivery | Получатели, группировка, шаблоны, Telegram limits и отправка | [Маршрутизация и доставка](delivery.md) |
| Runtime и operations | Конфигурация, жизненный цикл, секреты, здоровье и эксплуатационные сигналы | [Runtime и эксплуатация](operations.md) |

Каждый дочерний контракт должен оставаться самостоятельным и обычно короче 500 строк. Если у одного контракта появляются разные источники, протоколы или циклы выпуска, вынести их в подмодули, оставив родителю только инварианты и ссылки. Не копировать один контракт в несколько документов.

Сводка и продолжения конкретной работы имеют самостоятельный контракт: [история работы](work-history.md).

## Порты ядра

Имена ниже описывают границы; фактическая минимальная реализация и оставшиеся части перечислены в дочерних контрактах. Общие source/session/telemetry механизмы принадлежат [серверному ядру](../../shared/server-runtime.md).

| Порт | Операции/ответственность | Первые адаптеры |
|---|---|---|
| `SourceObservationPort` | Нормализовать адресное чтение source; сохранить checkpoint для Mesh/legacy poll | Точечные Firestore reads; МЭШ HTTP poller; bounded legacy bridge |
| `IdentityRegistryPort` | Найти Telegram account, активные family links и адресатов; создать/отозвать link | Firestore registry |
| `EventLedgerPort` | Атомарно записать уникальное событие и его исходные ссылки; читать прогресс обработки | Firestore ledger |
| `DeliveryOutboxPort` | Создать/захватить/завершить job, записать попытку и `retryAt` | Firestore outbox |
| `MessageRendererPort` | Преобразовать событие и разрешённый контекст в одну или несколько частей | Deterministic template renderer |
| `TelegramDeliveryPort` | Отправить текст/части, вернуть message IDs либо классифицированную ошибку | grammY Bot API adapter |
| `ClockPort` | Текущее время и задержки для окон/повторов | System clock |
| `LoggerPort` | Структурированные безопасные операционные записи | stdout JSON logger |

Доменное ядро зависит от портов; адаптеры зависят от порт-контрактов. Адаптеры не вызывают друг друга напрямую. Application services связывают шаги процесса и транзакционные границы. Для новых источников добавляется source adapter и mapping specification; для нового канала доставки добавляется delivery adapter и renderer, не меняя классификатор существующих событий.

## Контракты данных

Общие обязательные поля нормализованного события:

```text
schemaVersion, eventId, source, sourceEventKey, sourceRevision,
eventType, familyId, childId, occurredAt, detectedAt,
subject?, title?, before?, after?, contextRefs[], privacyClass
```

- `eventId` стабилен при повторной обработке одной ревизии и вычисляется без случайных компонентов.
- `occurredAt` берётся из источника, если подтверждён; `detectedAt` — время worker. Не подменять одно другим.
- `before`/`after` содержат только поля, нужные получателю. Закрытые ответы, пароли, токены, закрытые пояснения и сырые payload целиком не попадают в Telegram.
- `contextRefs` — типизированные внутренние ссылки/идентификаторы; адаптер renderer превращает их в URL только при наличии безопасного маршрута.
- Смена схемы делается явно через `schemaVersion`; совместимость читателей и сохранённых документов описывается до миграции.

Подробная семантика event types, idempotency keys, состояний jobs, retry policy и схем коллекций находится в дочерних спецификациях.

## Расширение без перестройки ядра

1. **Новый источник**: определить владение и полноту сигнала; добавить source-specific spec, adapter, mapping в стабильные `eventType`, fixture-контракт и checkpoint. Нельзя добавлять SDK-логику в домен.
2. **Новый тип события**: описать наблюдаемые поля, допустимые изменения, неизвестные/удалённые состояния и ключ дедупликации; добавить renderer mapping и проверочные примеры. Не распознавать тип по свободному тексту через LLM.
3. **Новый получатель/роль**: расширить identity policy и resolver с явным правилом авторизации и privacy class. Не выводить права из Telegram username.
4. **Новый канал**: реализовать `DeliveryPort`, адаптировать части/ошибки и outbox policy. Источник не должен знать о Telegram.
5. **Новый deployment**: заменить entrypoint/runtime adapter согласно operations spec. Use case и порты остаются прежними.
6. **Новая настройка события**: только после отдельного контракта предпочтений; отсутствие настройки трактуется единообразно, миграция существующих связей описывается явно.

Каждое расширение обновляет этот root только если меняется общая граница или инвариант; остальные изменения остаются в модульном документе. Новые документы связываются в [карте продукта](../../product/README.md) и [карте файлов](../../file-map.md).

## Порядок реализации и состояние

| Этап | Результат | Статус |
|---|---|---|
| A | Архитектура, события, privacy boundary, deployment decision | Спецификация в работе; данный документ — целевая граница |
| B | Core contracts, Firestore ledger/outbox, тестируемая идемпотентность | Реализован core/ledger; эксплуатационный rollout отдельно |
| C | Telegram `/start`, реестр аккаунтов и безопасная семейная привязка | Локальный CLI issuer/registry/disconnect есть; web UI отсутствует |
| D | Firestore observation, затем МЭШ polling и source mappings | Реализованы локальные adapters/pipeline и opt-in wiring; технические живые цепочки проверены, полный source-check18.10 —93/93 |
| E | Routing, structured templates, retry/recovery и team alerts | Частично; family renderer/outbox есть, durable grouping и compact renderer есть; team route отсутствует |
| F | Операционный запуск, минимальные IAM/secrets, мониторинг и контролируемый rollout | Mac LaunchAgent установлен, реальные probes/readiness проверены; внешние alerts отсутствуют |

Установка npm-пакета или документированный контракт не означает, что worker работает. Только явно запущенный `worker` принимает команды; delivery выключена по умолчанию. Фактический работающий режим подтверждается status и source health, а не документацией.

Первый срез: `node scripts/telegram-bot.mjs check` делает read-only `getMe` и сверяет `agi_edu_bot` без создания Firestore client. Явный `worker` использует ADC, проверяет project access до polling, поддерживает `/start` и sender-bound одноразовый `/stop`; pairing code погашается только trusted локальным CLI с доказанным source owner; web UI отсутствует. `--enable-delivery` отдельно включает обработку уже подтверждённых outbox jobs; Firestore/МЭШ observers включаются отдельными флагами, источники обнаруживаются автоматически; UI linking и team resolver planned; grouping/digest реализованы для семейных событий.

## Решения, ожидающие подтверждения/проверки

Независимая сверка документации и локального кода за 2026-10-16 зафиксирована в [аудите Telegram self-review](../../audits/telegram-self-review-2026-10-16.md); он сохраняет состояние foundation до подключения источников. Последующий increment описан в [решении о source wiring](../../decisions/telegram-source-wiring-2026-10-17.md); вопросы эксплуатации остаются открытыми.

- Постоянный локальный LaunchAgent реализован; доступность выключенного/спящего Mac не гарантируется.
- Web linking flow и retention; локальный код уже имеет TTL10минут и cooldown60секунд.
- Реальные Firestore paths/owners/revisions и корректность event mappings.
- Схема связей, ledger и outbox, включая retention и доступ к персональным данным.
- Категорийные шаблоны, ссылки и окончательный формат родительского/командного дайджеста.
- Гарантируемая задержка с учётом МЭШ polling, дедлайна группировки и rate limits.
