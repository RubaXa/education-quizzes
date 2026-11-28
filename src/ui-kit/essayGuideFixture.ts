/** @see ../../docs/decisions/literature-essay-examples-2026-11-28.md */
/** Public examples; all observations below describe a synthetic task, never a family.
 * @see ../../docs/modules/reviews/literature-essay-grade6.md */
import type {EssayGuide} from '../../packages/education-presentation/literature-essay.mjs'
import type {ReviewChecklistData} from '../../packages/education-presentation/review-checklist.mjs'
/** Explicitly authored pupil version; no runtime projection from a private guide. */
export const essayChecklistFixture:ReviewChecklistData={version:1,title:'О сочинении',items:[
 {id:'main-idea',label:'Своя мысль',state:'confirmed',explanation:'Ты сразу сказал, что думаешь о герое.',evidence:[{uploadId:'demo-photo',location:'Начало',quote:'Я думаю, что поступок героя показывает его смелость.'}]},
 {id:'explanation',label:'Почему этот пример подходит',state:'developing',explanation:'Событие названо. Связь с твоей мыслью пока не объяснена.',improvement:'Объясни, как поступок показывает смелость.',evidence:[{uploadId:'demo-photo',location:'Середина текста',quote:'Он вернулся за другом.'}]},
 {id:'ending',label:'Конец текста',state:'unknown',explanation:'Конца текста на фото нет. Пока нельзя сказать, есть ли вывод.',evidence:[]},
 {id:'required-form',label:'Обращение к герою',state:'not-applicable',explanation:'Ты пишешь рассуждение. Обращение нужно в письме, а здесь — нет.',evidence:[]},
]}
export const essayGuideFixture:EssayGuide={
 version:2,profileId:'literature-essay-grade6',grade:6,gradeSourceRef:'demo:confirmed-grade6',
 genre:'reasoning',topic:'Почему поступок героя меняет отношение читателя?',
 genreReason:'Проблемный вопрос требует объяснения поступка с опорой на произведение.',
 checks:[
  {id:'main-idea',dimension:'topic',label:'Есть своя мысль',state:'confirmed',expected:'Выразить отношение к поступку героя.',reason:'Во вступлении уже названа мысль, которую можно обосновать.',evidence:[{uploadId:'demo-photo',location:'Условная работа · начало',quote:'Я думаю, что поступок героя показывает его смелость.'}]},
  {id:'explanation',dimension:'reasoning',label:'Эпизод объясняет мысль',state:'developing',expected:'Объяснить, как эпизод подтверждает мысль.',reason:'Здесь названо действие. Его связь со смелостью ещё можно раскрыть.',evidence:[{uploadId:'demo-photo',location:'Условная работа · основная часть',quote:'Он вернулся за другом.'}]},
  {id:'ending',dimension:'composition',label:'Итог следует из рассуждения',state:'unknown',expected:'Подвести итог собственной мысли.',reason:'Конец условной работы не показан; отсутствие данных не означает отсутствие заключения.',evidence:[]},
  {id:'required-form',dimension:'composition',label:'Есть обращение к герою',state:'not-applicable',expected:'Обращение нужно только для письма.',reason:'Здесь задано рассуждение, а не письмо. Обращение не требуется.',evidence:[]},
 ],
 expectations:[
  {id:'topic',label:'Тема и мысль',expected:'Ответить на вопрос темы своей мыслью.',state:'confirmed',observation:'В начале сформулировано отношение к поступку.',location:'Условный текст · вступление'},
  {id:'reasoning',label:'Рассуждение',expected:'Объяснить связь эпизода со своей мыслью.',state:'developing',observation:'Событие названо; его значение пока не объяснено.',location:'Условный текст · основная часть'},
  {id:'text-evidence',label:'Опора на произведение',expected:'Использовать точные и существенные эпизоды.',state:'unknown',observation:'В этом примере оригинал произведения не подключён.',location:'Условный текст · пример'},
  {id:'composition',label:'Композиция',expected:'Связать начало, развитие и итог мысли.',state:'confirmed',observation:'Все три функции в тексте присутствуют.',location:'Условный текст · весь лист'},
  {id:'language',label:'Речь',expected:'Выражать связи понятно и точно.',state:'developing',observation:'Один переход между предложениями требует уточнения.',location:'Условный текст · абзац2'},
  {id:'revision',label:'Редактирование',expected:'Уточнять текст, сохраняя замысел.',state:'unknown',observation:'Собственная поправка ещё не получена.',location:'Условный текст · история'},
 ],
 structure:[{label:'Начало',description:'Назвать вопрос и свою мысль о нём.'},{label:'Развитие',description:'Выбрать нужный эпизод и объяснить, как он поддерживает мысль.'},{label:'Итог',description:'Вернуться к вопросу и подвести итог объяснения.'}],
 examples:[
  {id:'pupil-letter',title:'Письмо литературному герою',genre:'creative',source:{url:'https://nsportal.ru/ap/library/literaturnoe-tvorchestvo/2014/02/23/pismo-literaturnomu-geroyu',title:'НС Портал · творческая работа',author:'Максим Епанешников · 6 класс, по подписи публикации',attribution:'student-publication',publishedAt:'2014-02-23',checkedAt:'2026-11-28'},
   structure:[{label:'Обращение',description:'Автор обращается к Владимиру Дубровскому и обозначает дистанцию между эпохами.'},{label:'Содержательный отклик',description:'Личное отношение подкрепляется мотивами поступков героя.'},{label:'Завершение письма',description:'Собственный вывод о значимых качествах соединяется с подписью адресанта.'}],
   takeaway:'Личная оценка получает литературную опору; начало и конец сохраняют форму письма.',limitations:'Жанр письма назначается отдельно. Для проблемного сочинения не нужны обращение и подпись. Это реальная публикация, но школьная отметка за неё не указана.'},
  {id:'comparative-model',title:'Жилин и Костылин · разные судьбы',genre:'comparison',source:{url:'https://litrekon.ru/sochineniya/po-literature/kostylin-i-zhilin-raznye-sudby-po-rasskazu-kavkazskij-plennik/',title:'Литрекон · сравнительное сочинение',author:'Виктория Комарова · автор указана под текстом',attribution:'editorial-model',publishedAt:'2021-12-30',checkedAt:'2026-11-28'},
   structure:[{label:'Основание сравнения',description:'В начале обозначены два героя, общая ситуация и вопрос о различии их судеб.'},{label:'Сопоставление',description:'Поведение обоих сопоставляется в одинаковых обстоятельствах: выкуп, жизнь в плену и побег.'},{label:'Вывод',description:'Итог связывает разное поведение с различием судеб.'}],
   takeaway:'Сравнивать по общим основаниям: обстоятельство → поведение каждого → объяснение различия.',limitations:'Это образец автора сайта, а не подтверждённая работа шестиклассника.581слово не задаёт школьный объём. Оценочные обобщения о богатстве и характере спорны; их нельзя переносить как обязательные выводы или доказанные факты.'},
 ],
}
