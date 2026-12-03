import {describe,it,expect} from 'vitest'
import {compareSources} from './source-similarity.mjs'
const text='Один два три четыре пять шесть семь восемь девять десять одиннадцать двенадцать тринадцать четырнадцать пятнадцать шестнадцать'
const source=(id,body)=>({id,kind:'internet',title:`Источник ${id}`,ref:`https://example.org/${id}`,text:body,checkedAt:'2026-12-03T14:00:00Z',verified:true})
const input=(patch={})=>({contentKind:'prose',learnerText:text,transcriptionVerified:true,coverage:'complete',sources:[source('one',text)],exclusions:[],search:{state:'performed',queries:['обезличенная фраза'],checkedAt:'2026-12-03T14:00:00Z'},...patch})
describe('observable text overlap, not an authorship verdict',()=>{
 it('computes a union of positions rather than summing duplicate sources',()=>{
  const r=compareSources(input({sources:[source('a',text),source('b',text)]}),'2026-12-03T14:01:00Z')
  expect(r.percentage).toBe(100);expect(r.matchedWords).toBe(16);expect(r.sources).toHaveLength(2)
 })
 it('does not erase a different number, reorder words or silently stem words',()=>{
  const r=compareSources(input({learnerText:'В первой группе 18 детей во второй группе 12 детей и ещё несколько учеников.',sources:[source('a','В первой группе 19 детей во второй группе 13 детей и ещё несколько учениц.')]}))
  expect(r.percentage).toBe(0)
 })
 it('keeps overlaps that extend beyond an earlier match in the same source',()=>{
  const r=compareSources(input({sources:[source('a','Один два три четыре пять шесть. Пример: четыре пять шесть семь восемь девять десять одиннадцать двенадцать тринадцать четырнадцать пятнадцать шестнадцать')]}))
  expect(r.matchedWords).toBe(16);expect(r.percentage).toBe(100)
 })
 it('excludes only explicitly identified assigned text and retains raw evidence',()=>{
  const r=compareSources(input({exclusions:[{text,reason:'Это дословная обязательная цитата задания.'}]}))
  expect(r.rawPercentage).toBe(100);expect(r.percentage).toBeNull();expect(r.excludedWords).toBe(16)
  expect(()=>compareSources(input({exclusions:[{text:'Этого нет в работе',reason:'Цитата'}]}))).toThrow()
 })
 it('does not turn missing sources, short text or uncertain OCR into zero',()=>{
  for(const patch of [{sources:[]},{learnerText:'Совсем короткий ответ'},{transcriptionVerified:false},{coverage:'partial'}]){
   const r=compareSources(input(patch));expect(r.percentage).toBeNull();expect(r.status).not.toBe('checked')
  }
  expect(compareSources(input({transcriptionVerified:false})).sources[0].rawPercentage).toBeNull()
 })
 it('labels a matching assigned vocabulary list separately from prose',()=>{
  const r=compareSources(input({contentKind:'word-list',learnerText:'природа привет причина',sources:[source('list','причина природа привет')]}))
  expect(r.rawPercentage).toBe(100);expect(r.percentage).toBeNull();expect(r.status).toBe('not-comparable')
 })
 it('cannot estimate copying from a platform score or conventional formula',()=>{
  for(const contentKind of ['formula','platform-result'])expect(compareSources(input({contentKind})).percentage).toBeNull()
 })
 it('retains exact source failures and scopes a comparison to checked sources',()=>{
  const r=compareSources(input({search:{state:'unavailable',queries:['запрос'],reason:'HTTP429',checkedAt:'2026-12-03T14:00:00Z'}}))
  expect(r.status).toBe('partial');expect(r.search.reason).toBe('HTTP429');expect(r.percentage).toBe(100)
 })
})
