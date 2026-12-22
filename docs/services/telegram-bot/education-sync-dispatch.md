---
id: service.telegram-bot.education-sync-dispatch
status: accepted
implementation: partial
created: 2026-10-19
updated: 2026-11-19
parent: service.telegram-bot
uses:
  - shared.server-runtime
  - service.telegram-bot.operations
  - service.telegram-bot.mesh
  - service.operator-cli
  - module.synchronization.execution-artifact
consumers:
  - Telegram worker
  - EducationSync workflow
  - Education operator
code:
  - packages/telegram-notifications/application/education-sync-dispatcher.mjs
  - scripts/education-sync-dispatch.mjs
  - sync/dispatch-workspace.mjs
sections:
  - single-drainer
  - назначение-и-границы
  - события-и-устойчивость
  - запуск-и-подтверждение
  - конфигурация-и-эксплуатация
  - проверки-и-статус-выпуска
---

# Автоматический запрос EducationSync

Решение 22.12: новый манифест `modeVersion: 1` указывает `requiredModes` для frozen generation. События расписания и ДЗ запускают `mesh`; ученические работы — `review`; отдельные действия помогают по своему существующему адресному пути. Оценки сохраняют уведомления без пробуждения этих режимов. Код подтверждает перед `next` успешные mode receipts, точный отпечаток манифеста и закрытие адресных jobs. Право исполнения проверяется и продлевается перед мутациями, окончанием и квитанциями. Оба режима вызывают автоматический исполнитель, не просят вручную продолжить после первого отчёта. Ниже legacy описания прежнего смешанного цикла применяются только к старым вызовам.


## Одна сессия разбора очереди {#single-drainer}

Решение семьи05.11.2026 заменяет повторные сообщения по таймауту ожидания:
один запуск агента последовательно разбирает серверную очередь. Firestore остаётся
единственным источником заданий, владельца и lease. Локальные закрытые файлы —
проекция прогресса и пакеты для чтения агентом; они не создают вторую очередь.

Подтверждённое транспортом queued не протухает через10минут. Пока сообщение ждёт
или агент выполняет пакет, новые события только дополняют pending. Истечение lease
у действительно начавшего работу агента сохраняет прежний маршрут восстановления;
старый токен не разрешает heartbeat/завершение после перехвата.

После claim агент вызывает tasks. Ответ содержит generation, manifestPath,
progressPath. Пакет находится в `.local/education-sync-dispatch/tasks/REQUEST/batch-GENERATION/`;
прогресс — в `.local/education-sync-dispatch/work/REQUEST/progress.json`, права0600.
Повтор `claim` из того же `CODEX_THREAD_ID` с сохранённым приватным claim сначала
сверяет хеш токена, request и действующий серверный lease. Только совпадение
возвращает `claimed, reused:true` с прежним файлом и продлевает владение; это
восстановление потерянного ответа, а не второй исполнитель. Другой чат, отсутствие
метаданных владельца или несовпадение токена сохраняют прежний ответ `running`
и не меняют файл. Старый claim можно продолжить явно через `heartbeat --claim-file`.
Фаза обновляется командой `progress --request ID --claim-file PATH --phase PHASE`,
которая сперва проверяет и продлевает серверное владение. Payload источников,
пароли и токен владения не входят в progress. Существующий claim-файл остаётся
локальным полномочием; отдельный независимый файловый mutex не вводится.

Каждый успешный heartbeat также фиксирует реальную реакцию в progress, сохраняя
фазу и поколение. Действующий worker на своём существующем проходе диспетчера
обновляет закрытый `health.json`: `checkedAt`, `workerPid`, `lastReactionAt`,
`silentForMs`, `state`. После пяти минут без реакции состояние — `stalled`.
Часы наблюдателя не продлевают серверный lease и не обновляют время реакции:
живой Telegram-worker не доказывает работу учебного агента. Наблюдение использует
уже прочитанное состояние dispatcher, без дополнительного Firestore polling,
нового расписания, сообщения в чат, второго claim или автоматического зачёта.
`status` показывает время claim/heartbeat, срок lease и такое же вычисляемое
состояние. Зависание явно видно, но оно не разрешает параллельный запуск: безопасное
продолжение использует тот же проверенный claim; истёкший токен по-прежнему fenced.

После публикации, проверки обеих ролей и конечного inbox агент вызывает
`next --request ID --claim-file PATH --generation N`. Команда проверяет завершение
всех action jobs текущего диапазона. В одной транзакции она либо подтверждает пакет
и замораживает следующий (`continued`, тот же request и lease), либо видит пустую
очередь и освобождает владение (`completed`). Новое событие на границе транзакции
попадает в следующий пакет либо создаёт следующее пробуждение после завершения.
Повтор старого N возвращает stale_batch и не подтверждает новый пакет. Нельзя
называть next до фактического исполнения: квитанция очереди не проверяет педагогику.

При continued агент читает новый tasks в той же сессии. Первое пробуждение требует
свежие inventory/inbox/42дня; новый пакет Mesh или legacy work требует новый полный
проход. Чистый Firebase пакет внутри этой сессии использует уже полученные квитанции
и проверяется независимо. Замороженный диапазон не расширяется: следующий диапазон
получает отдельное явное подтверждение. Source blocker и история gap сохраняются
в независимой action lane. Старый complete поддерживается для совместимости.

Только после серверного acknowledgement удаляется соответствующая рабочая папка
batch-N. Исходники, загрузки, результаты и история Firebase сохраняются. При сбое
до acknowledgement папка остаётся; после сбоя локальной записи оператор перечитывает
tasks текущего серверного поколения, а не подтверждает старый пакет повторно.
После completed остаётся краткий progress с последним подтверждённым поколением;
claim удаляется. Это контракт и локальные тесты, до установки worker не live выпуск.
Совместимые complete/fail/block также фиксируют конечную фазу progress; закрытый
запуск не должен оставаться визуально claimed после удаления полномочия.

Контракт готового закрытого плана исполнения, freshness и no-op dispatch задаёт [execution artifact](../../modules/synchronization/execution-artifact.md). Диспетчеризация общего запроса не считается готовым execution artifact.

## Назначение и границы

Telegram production worker и отдельный dispatch CLI используют общий Firestore factory из `packages/education-runtime/firestore.mjs` и `@google-cloud/firestore`, присутствующий в `dependencies`. Их транзитивные runtime import graphs не должны ссылаться на `firebase-admin`, который остаётся dev-only для совместимости прежних операторских CLI. Регрессионная проверка валидирует production dependency closure обоих entry points.

Принятое actionable event запускает EducationSync по решению21.11: свежие inventory/inbox, затем первым точный frozen пакет полученных работ и ответов, адресная публикация и обе роли. После этого `education reconcile --apply` проверяет МЭШ не чаще раза в час: полный42-дневный снимок того же владельца/аккаунта моложе часа переиспользуется с исходным временем; неполный не подходит. Artifact ограничивает action-диапазон, а актуальность источников и остальных очередей учитывается отдельно. Обнаружение и маршрутизация детерминированы; LLM не стоит между источником и Telegram. Диспетчер не копирует загрузчик МЭШ и педагогические правила. Чат использует `$education-sync`, штатный CLI и общие registry/session/credentials/телеметрию. [Основание](../../decisions/learner-work-first-hourly-mesh-2026-11-21.md).

Общий workflow обслуживает все подключённые семьи. Конкретный существующий чат задаётся конфигурацией маршрута исполнения; это не список разрешённых семей или детей. Новый чат самопроизвольно не создаётся. Командный текст формируется из доверенного шаблона и ID запроса; текст ДЗ, имена и credentials в него не подставляются.

## События и устойчивость

Триггер — принятый actionable event из единой `educationEvents` очереди с подтверждённым owner и стабильным event ID. МЭШ delta публикуется в неё после успешного HTTP snapshot; клиентские help, quiz, upload и поддержанные material actions поступают напрямую или через временный compatibility reconciler. `technical.probe`, parent guidance/decision, review receipts и shadow не запускают workflow. Новый Mesh delta уже существующей baseline пригоден независимо от исторического имени origin bootstrap/live.

Dispatcher хранит Mesh trigger refs и typed action refs в одном generation-fenced request. Action task сохраняет event ID, event type, exact sourceRef и immutable artifact reference; материал может попасть в `ingest-material` только из точного источника со статусом `needs-identification`. Типы маршрутизации фиксированы: help → triage-help, quiz followup → generate-followup, quiz submission → review-quiz, upload confirmation → review-work, material ready → ingest-material. Неподдержанный или неразрешимый action visibly blocks. Окно20секунд собирает близкие события; новые события во время выполнения создают следующее поколение.

Состояния различают pending, sending, queued, uncertain, running, blocked и completed. Ошибка/потеря ответа CLI не доказывает отсутствие отправки. Повтор использует тот же request ID до его разрешения; выполняющая сторона атомарно получает claim, поэтому повтор сообщения не разрешает второй активный запуск. Все переходы проверяют request/state/claim; поздний queue acknowledgement не может перезаписать уже running/completed. Новые generation остаются pending после завершения прежней.

Успешная регистрация нового события возвращает локальному worker `nextDueAt` и будит dispatcher; ожидание заканчивается на максимуме debounce/retry сроков для actionable pending state. Отложенное состояние queued/running и блокировка без нового допустимого поколения не получают таймер повторного dispatch. Доказанное source-wait с новым поколением получает срок debounce; тот же watermark не создаёт периодических дорогих запусков. Внешнее завершение claim/workflow обнаруживается idle polling с базовым максимумом60 секунд и jitter до20% (до72 секунд); durable state позволяет восстановиться после перезапуска.

Уточнение26.10: один ожидающий запрос объединяет все новые события до первого
workflow claim. Отправка сообщения в Codex не фиксирует окончательный объём:
атомарный первый claim обновляет generation, source watermark и диапазон action
до текущего состояния, сохраняя request ID и очищая поглощённый pending.
Exporter вызывается всегда, даже если при отправке сообщения actions ещё не было.
После claim диапазон неизменен; новые события складываются в один следующий
pending пакет. Повторный/истёкший claim и старые запросы без явного признака
`coalesceBeforeClaim` сохраняют прежний диапазон. Действующая legacy action lane
не поглощается. Permission/manual-review блокировки не снимаются этим изменением.
История событий и отдельные учебные работы сохраняются; они не являются дублями
запусков. Повтор transport при неизвестной доставке использует тот же request ID
и не даёт второго активного workflow.

## Запуск и подтверждение

Транспорт — официальный `codex queue --thread UUID --message TEXT` с абсолютным путём CLI, без shell. Его exit0 означает принятие сообщения очередью, **не завершение синхронизации**. Ограничены время и размер stdout/stderr; исходные выводы CLI не пишутся в публичный журнал. Тайм-аут уничтожает дочерний процесс, учитывается неоднозначность доставки.

Сообщение требует сначала `claim --request ID`. Только ответ claimed разрешает полный workflow; running/completed/stale/иная ошибка останавливают повтор. Секрет claim находится в закрытом0600 файле вне Git и argv; операторский stdout содержит только путь. Между длительными стадиями вызывается heartbeat. После фактического успеха выполняется complete с тем же request и claim-file; при временной ошибке — fail с честным результатом. Пользователь19.10 прямо разрешил постоянную стандартную синхронизацию подтверждённых материалов МЭШ и их размещение в настроенном каталоге своего Яндекс.Диска с ссылкой для Education. Для каждого очередного такого вложения новое подтверждение не запрашивается; это не разрешает произвольные внешние назначения или отмену owner/hash/privacy проверок.

Остановка использует типизированные причины `permission_required`, `source_unavailable`, `manual_review_required`; новые события сохраняются, Telegram работает независимо. Недоступность учебного источника не должна навсегда останавливать новые изменения. Для доказанного `source_unavailable` с известным attempted generation новые уникальные Mesh/work/action поколения дают один общий полный повтор после debounce. Проверяется максимум попыток внешнего запроса и старой заблокированной action lane. Без более нового поколения повтор не разрешён. Permission/manual-review, неизвестный watermark, повреждённые диапазоны и действующие аренды автоматически не обходятся.

Повтор получает новый request ID и атомарно фиксирует текущее поколение и объединённый диапазон от `completedActionGeneration` до максимального подтверждённого upper bound. Старый source blocker сохраняется в безопасном журнале, заблокированная source-unavailable lane становится `superseded`, а не `completed`; её незавершённые действия включаются в новый диапазон. Старые токены и request ID не разрешают подтверждение нового запуска. Новые события во время работы остаются за frozen range до следующего запуска. Повторная недоступность снова фиксируется как blocker; она не засчитывает полный цикл или непроверенные действия. Это также восстанавливает накопленные поколения после перезапуска worker без ручного `resume`. [Решение и регрессия](../../decisions/source-wait-generations-2026-10-22.md).

`complete` входного события и fanout означают принятую маршрутизацию, не завершение EducationSync. Read-only dispatch status отдельно показывает статус запроса, поколения, action bounds, attempted generation и безопасную запись прежней source-проблемы.

Доставка уведомления не зависит от скорости Codex. Отдельный dispatcher loop и deadline не задерживают outbox, Telegram polling и source observation. Физический Mac и приложение/учётная запись Codex должны быть доступны; это не облачная гарантия работы во сне или при выключенном хосте.

## Конфигурация и эксплуатация

Opt-in задаёт `EDUCATION_SYNC_CODEX_PATH` (абсолютный исполняемый CLI), `EDUCATION_SYNC_THREAD_ID` (существующий UUID), `EDUCATION_SYNC_PROJECT_ROOT` (актуальный основной checkout Education с операторским CLI). Допустим опциональный `EDUCATION_SYNC_REMOTE` с локальным unix endpoint; отсутствие remote использует стандартный transport CLI. Частичная/неверная конфигурация отклоняется. При установке непустая конфигурация сохраняется в приватном JSON-файле поддержки LaunchAgent (только CLI path, thread ID, project root и remote) и восстанавливается при последующей установке без этих env vars; повреждённая/небезопасно доступная сохранённая запись или частично заданные явные vars завершают установку ошибкой. Секреты в этой записи не сохраняются. Claim workflow работает из основного checkout, не из сокращённого worker release.

Операторские команды `node scripts/education-sync-dispatch.mjs status|claim|heartbeat|complete|fail|block|resume` показывают различимые стадии; credential token не выводится. `events --since ISO` выдаёт ограниченный список последних opaque event IDs без payload. `enqueue-event --event-id HASH` адресно читает ledger, проверяет допустимый Mesh или подтверждённый Firestore work type и текущего зарегистрированного владельца. Work дедуплицируется по хешированным scope/work identity/type, чтобы метаданные не запускали повторную работу. Это не создание фиктивной оценки или ДЗ.

Claim freezes the exact lower/upper action generation range. The existing EducationSync exporter reads these exact jobs by request and opaque page cursor; this bounds action execution but does not replace the required fresh global inbox and Mesh scan. Claim completion is rejected while any frozen action job is not `done`; a scoped action completion never closes the global Mesh request. Request output exposes counts and manifest path only; source payload/artifacts stay private. Every request starts the full `$education-sync` path whether or not a typed action artifact applies.

Сохранённые action lanes читаются для совместимости и сохраняют request ID, lease, frozen range и fencing. Действующая lane не вытесняется. При source-unavailable блокировке и новом поколении общий повтор поглощает её незавершённый диапазон; отдельный второй full42 для того же поколения не создаётся. Операторский resume остаётся адресным средством для явного решения; автоматическое восстановление не нуждается в нём. Правило полного source check для каждого запуска и запрет расширять диапазон уже полученного claim сохраняются.

Это не заявляет выпуск полного action-to-artifact workflow: локальная реализация и тесты не подтверждают deployed producer coverage, artifact freshness rollout или live completion для каждой action family.

Поэтому реализация диспетчера отмечена как `partial` относительно принятого контракта: приведённые ниже live readback receipts остаются историческими подтверждениями прежнего dispatch/workflow, но не подтверждают наличие готового execution artifact или freshness validator.

## Проверки и статус выпуска

Read-only `events --since ISO` выдаёт только ограниченный список IDs/типов/времён для подтверждённых текущих владельцев. Firestore latency starts at source action time; it no longer measures discovery-listener delay because queue events arrive through the shared ingress. Школьная дата МЭШ не используется как метрика транспорта; отсутствующее/некорректное время не подменяется нулевой задержкой.

Обязательны сетевые заглушки и регрессии: тихий bootstrap/technical probe, повтор event ID, несколько событий за окно, новое событие во время running, потеря queue ack, быстрый claim до queue ack, late ack после complete, падение/повтор claim, stale token, зависший/неубиваемый CLI, oversized output, отсутствие transport/config и отсутствие горячего polling цикла. Runtime startup/source/delivery deadlines проверяются отдельно, включая реальное завершение дочернего процесса до поздней записи.

Живой выпуск требует три отдельных доказательства: natural Mesh ledger → точный outbox/digest receipt; CLI → ответ **того же** существующего чата; durable dispatch request → claimed/running → фактический результат workflow → complete либо явная блокировка. Демонстрационная technical.probe не заменяет первое доказательство. До получения всей цепочки implementation остаётся partial; локально проходящие тесты не объявляются выпущенной возможностью.

Live readback19.10: main3a7ac5b/worker40e370396896d1ce33e2085b,39файлов совпали;5naturalMesh events доставлены одной сводкой. Постоянный worker сам поставил один запрос generation5 в существующий EducationSync: queued→claimed/running и heartbeat подтверждены. Workflow собрал42дня и опубликовал три новые оценки с readback; перенос конкретного teacher attachment на пользовательский Диск отклонён auto-review, запрошено точное разрешение. Пользователь затем прямо подтвердил этот конкретный перенос и постоянную стандартную синхронизацию; разрешение передано исполняющему чату. Полное завершение подтверждается отдельным durable acknowledgement, а не этим разрешением. Этот реальный сценарий потребовал отдельного blocked/explicit-resume состояния вместо бесконечных минутных повторов.


Итоговый readback19.10: после main75b425c установлен worker34b3a4c68e7bf9b4556e1429;39файлов release совпадают с исходниками. Все93области успешно прочитаны, checkpointFresh93, неизвестных/просроченных0. Пять natural events покрыты одной уникальной Telegram receipt; pending/retry0. Автоматически созданный запрос44320156-3b17-47e7-8498-846d469d282d прошёл claim/heartbeat и фактический полный цикл42дней. Workflow самостоятельно записал completed19.10 в11:33:53UTC; итоговые очереди0/0/0. Разрешённый оригинал учителя опубликован и перечитан. Обнаруженный пропуск inbox уведомлений после сверки оценок восстановлен [штатной адресной командой](../../decisions/grade-notice-recovery-2026-10-19.md):6документов для3оценок, повтор created0/verifiedtrue. Эти факты завершают требуемую живую цепочку; доступность Mac/Codex остаётся эксплуатационным условием.


### Независимая обработка Firebase после ошибки МЭШ

Локальное изменение: если смешанный запрос остановлен с `source_unavailable` и содержит замороженный диапазон действий Firebase, диспетчер может создать отдельную action lane из этого диапазона. Состояние источника остаётся заблокированным; completion action lane не подтверждает сбор МЭШ. Пустой или некорректный диапазон не запускается. В отдельное сообщение передаётся точный диапазон; оно требует адресной проверки и readback без ожидания МЭШ. Доставка в чат и фактическая обработка не следуют из теста и требуют отдельной проверки установленного worker.


Если исторический диапазон действий заблокирован из-за отсутствующего источника, новый диапазон можно исполнять отдельно после его верхней границы. Блок сохраняется в истории, а общий непрерывный watermark не продвигается через незавершённые события. Это локальная реализация; фактический приём следующей загрузки проверяется после установки worker.


08.11: [Разрешение относится к операции](../../decisions/sync-permission-scope-2026-11-08.md).
Проверенные внутренние reconcile-day закрываются штатным ack-day без нового
разрешения после свежего readback обеих ролей. permission_required допустим только
для явного внешнего отказа с --operation и --denial-ref tool-policy:CALL_ID.
Голая метка не останавливает очередь; успешное восстановление очищает активную
диагностику, сохраняя историю. Новые события активной сессии остаются в пуле.
