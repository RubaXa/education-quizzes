/** @see ../../docs/decisions/literature-essay-examples-2026-11-28.md */
/** Age-specific expectations are guidance, never additional teacher obligations.
 * @see ../../docs/modules/reviews/literature-essay-grade6.md */
export const literatureEssayProfile = {
 id:'literature-essay-grade6',grade:6,
 specRef:'docs/modules/reviews/literature-essay-grade6.md',
 dimensions:['topic','reasoning','text-evidence','composition','language','revision'],
 genres:{
  reasoning:{title:'Рассуждение',structure:['Вопрос и своя мысль','Эпизоды и объяснение связи','Итог рассуждения'],focus:'Объяснить причины и последствия, связав эпизоды с мыслью.'},
  character:{title:'Характеристика героя',structure:['Представить героя','Черты через поступки и отношения','Обобщить характер'],focus:'Подтвердить черты героя существенными эпизодами.'},
  comparison:{title:'Сопоставление',structure:['Основание сравнения','Оба героя по общим признакам','Вывод о сходстве и различиях'],focus:'Сравнить по одним основаниям, а не пересказать две биографии.'},
  creative:{title:'Письмо или отзыв',structure:['Адресат или впечатление','Отклик с опорой на произведение','Завершение'],focus:'Сохранить жанр и собственный голос, не искажая произведение.'},
 },
 boundary:'МЭШ задаёт обязательный объём. Профиль не назначает отметку, минимум слов, цитат или абзацев.',
}
const text=(v,max)=>typeof v==='string'&&v.trim().length>0&&v.length<=max
const record=v=>v&&typeof v==='object'&&!Array.isArray(v)
const fields=(v,keys)=>record(v)&&Object.keys(v).every(k=>keys.includes(k))
const id=v=>typeof v==='string'&&/^[a-z0-9-]{1,64}$/.test(v)
export function essaySourceUrl(value){
 if(typeof value!=='string'||value.length>2000)return false
 // eslint-disable-next-line no-control-regex -- Reject controls and whitespace in source links.
 try{const url=new URL(value);return url.protocol==='https:'&&!url.username&&!url.password&&Boolean(url.hostname)&&!/[\u0000-\u0020]/u.test(value)}catch{return false}
}
function structureErrors(value,path){
 return !Array.isArray(value)||value.length<2||value.length>8||value.some(part=>!fields(part,['label','description'])||!text(part.label,100)||!text(part.description,400))?[`${path}: нужны функции частей и их объяснение.`]:[]
}
/** Optional for legacy guides. Validates the private packet, not literary merit. */
export function essayGuideErrors(guide){
 const g=guide?.essayGuide
 if(g===undefined)return []
 const p=literatureEssayProfile,errors=[]
 if(!fields(g,['version','profileId','grade','gradeSourceRef','genre','genreReason','topic','expectations','structure','examples','checks'])||![1,2].includes(g.version)||g.profileId!==p.id||g.grade!==6||!text(g.gradeSourceRef,300)||!Object.hasOwn(p.genres,g.genre??'')||!text(g.genreReason,500)||!text(g.topic,200))return ['essayGuide: нужны подтверждённый класс6, профиль, тема и основание жанра.']
 if(g.version===2||g.checks!==undefined){
  if(!Array.isArray(g.checks)||g.checks.length<1||g.checks.length>16||new Set(g.checks.map(c=>c?.id)).size!==g.checks.length)errors.push('essayGuide.checks: нужен адресный перечень критериев выбранной темы с уникальными ID.')
  for(const c of Array.isArray(g.checks)?g.checks:[]){
   if(!fields(c,['id','dimension','label','state','expected','reason','improvement','evidence'])||!id(c.id)||!p.dimensions.includes(c.dimension)||!text(c.label,100)||!['confirmed','developing','not-met','unknown','not-applicable'].includes(c.state)||!text(c.expected,500)||!text(c.reason,1000)||c.improvement!==undefined&&(!text(c.improvement,160)||c.reason.length>220||c.label.length>64)||!Array.isArray(c.evidence)||c.evidence.length>6)errors.push('essayGuide.checks: нужны состояние, ожидание и короткая причина, отдельно от грамотности.')
   if(['confirmed','developing','not-met'].includes(c.state)&&!c.evidence?.length)errors.push('essayGuide.checks: вывод о тексте требует его точного фрагмента.')
   for(const e of Array.isArray(c.evidence)?c.evidence:[])if(!fields(e,['uploadId','location','quote'])||!text(e.uploadId,128)||!text(e.location,200)||!text(e.quote,1200))errors.push('essayGuide.checks.evidence: нужны оригинал, место и дословная цитата ученика.')
  }
 }
 if(!Array.isArray(g.expectations)||g.expectations.length!==p.dimensions.length||new Set(g.expectations.map(e=>e?.id)).size!==p.dimensions.length||p.dimensions.some(key=>!g.expectations.some(e=>e?.id===key)))errors.push('essayGuide.expectations: оцените все шесть измерений, не только ошибки.')
 for(const e of Array.isArray(g.expectations)?g.expectations:[])if(!fields(e,['id','label','expected','state','observation','location'])||!text(e.label,80)||!text(e.expected,400)||!['confirmed','developing','unknown'].includes(e.state)||!text(e.observation,600)||!text(e.location,200))errors.push('essayGuide.expectations: нужны наблюдение и место; неизвестное не является ошибкой.')
 errors.push(...structureErrors(g.structure,'essayGuide.structure'))
 if(!Array.isArray(g.examples)||g.examples.length<2||g.examples.length>6)return [...errors,'essayGuide.examples: нужны как минимум два проверенных реальных примера.']
 if(new Set(g.examples.map(e=>e?.id)).size!==g.examples.length)errors.push('essayGuide.examples: ID повторяются.')
 for(const e of g.examples){
  if(!fields(e,['id','title','genre','source','takeaway','limitations','structure'])||!id(e.id)||!text(e.title,160)||!Object.hasOwn(p.genres,e.genre??'')||!text(e.takeaway,500)||!text(e.limitations,600))errors.push('essayGuide.examples: нужны тип, польза и границы применимости примера.')
  const s=e.source
  if(!fields(s,['url','title','author','attribution','publishedAt','checkedAt'])||!essaySourceUrl(s.url)||!text(s.title,200)||!text(s.author,160)||!['student-publication','editorial-model'].includes(s.attribution)||!/^\d{4}-\d{2}-\d{2}$/.test(s.publishedAt??'')||!/^\d{4}-\d{2}-\d{2}$/.test(s.checkedAt??'')||!Number.isFinite(Date.parse(s.publishedAt))||!Number.isFinite(Date.parse(s.checkedAt)))errors.push('essayGuide.examples.source: нужны HTTPS, авторство, даты публикации и проверки.')
  errors.push(...structureErrors(e.structure,'essayGuide.examples.structure'))
 }
 return errors
}
