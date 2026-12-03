/** @see ../../docs/modules/reviews/source-similarity.md */
import {useState} from 'react'
import SourceSimilarity from '@/components/SourceSimilarity'
import {compareSources} from '../../storage/source-similarity.mjs'
const text='В саду растут высокие деревья и цветут красивые цветы возле старого дома рядом с небольшой рекой'
const input={contentKind:'prose',learnerText:text,transcriptionVerified:true,coverage:'complete',exclusions:[],sources:[{id:'book',kind:'textbook',title:'Условный источник · пример UI Kit',ref:'demo-book:10',text:'В саду растут высокие деревья и цветут красивые цветы',checkedAt:'2026-12-03T14:00:00Z',verified:true}],search:{state:'performed',queries:['Условный запрос · реальные работы не используются'],checkedAt:'2026-12-03T14:00:00Z'}}
export default function SourceSimilarityExample(){
 const [state,setState]=useState('checked')
 const report=state==='unknown'?undefined:compareSources({...input,...(state==='excluded'?{exclusions:[{text:'В саду растут высокие деревья и цветут красивые цветы',reason:'Дословная фраза задана в условном упражнении.'}]}:state==='list'?{contentKind:'word-list'}:state==='partial'?{search:{...input.search,state:'unavailable',reason:'Условный источник временно недоступен: HTTP429.'}}:{})},'2026-12-03T14:00:00Z')
 return <section data-testid="similarity-showcase"><h3>Совпадения с источниками · родитель</h3><p>Синтетический текст, не работа ребёнка и не проверка авторства.</p><label>Пример <select aria-label="Состояние проверки совпадений" value={state} onChange={event=>setState(event.target.value)}><option value="checked">Есть совпадения</option><option value="excluded">Заданная цитата</option><option value="list">Словарный список</option><option value="partial">Источник недоступен</option><option value="unknown">Не проверено</option></select></label><SourceSimilarity report={report}/></section>
}
