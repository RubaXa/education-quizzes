/* @see ../../../docs/decisions/telegram-result-blocks-2026-11-07.md */
import { createHash } from 'node:crypto'
import { isValidEducationDayToken } from '../../education-presentation/notification.mjs'
import {parseGradeContext} from '../../education-presentation/grade-notification.mjs'

/** @see ../../../docs/services/telegram-bot/ports-and-events.md#domain-event-contract */
export const EVENT_TYPES = Object.freeze([
  'schedule.created', 'schedule.changed', 'schedule.cancelled',
  'homework.assigned', 'homework.changed', 'homework.cancelled',
  'grade.created', 'grade.changed', 'upload.confirmed',
  'quiz.started', 'quiz.submitted', 'review.changed', 'technical.probe', 'education.daily-summary',
])

const allowedTypes = new Set(EVENT_TYPES)
const sha = (value) => createHash('sha256').update(value).digest('hex')

export function stableEventId(input) {
  const { source, scopeKey, sourceEventKey, sourceRevision, eventType } = input
  if (!allowedTypes.has(eventType)) throw new Error('invalid_event_type')
  for (const value of [source, scopeKey, sourceEventKey, sourceRevision]) {
    if (typeof value !== 'string' || !value.trim()) throw new Error('invalid_event_identity')
  }
  const isHashed = input.identityEncoding === 'sha256-v1'
  const identities = [scopeKey, sourceEventKey, sourceRevision].map((value) => isHashed && /^[a-f0-9]{64}$/.test(value) ? value : sha(value))
  return sha(JSON.stringify([source, ...identities, eventType]))
}

/** Accepts only the normalized projection; source payloads must never be passed through. */
export function createDomainEvent(input) {
  if (!allowedTypes.has(input?.eventType)) throw new Error('invalid_event_type')
  if (!['mesh', 'firestore'].includes(input.source)) throw new Error('invalid_event_source')
  if (!['family-summary', 'team-summary', 'restricted'].includes(input.privacyClass)) throw new Error('invalid_privacy_class')
  for (const key of ['familyId', 'childId', 'scopeKey', 'sourceEventKey', 'sourceRevision']) {
    if (typeof input[key] !== 'string' || !input[key].trim()) throw new Error('invalid_event_identity')
  }
  if (input.workRef !== undefined && !safeWorkRef(input.workRef, input.source, input.eventType)) throw new Error('invalid_work_ref')
  const detectedAt = safeIso(input.detectedAt)
  if (!detectedAt) throw new Error('detected_at_required')
  const eventId = stableEventId(input)
  return Object.freeze({
    schemaVersion: 1,
    eventId,
    source: input.source,
    identityEncoding: 'sha256-v1',
    sourceEventKey: sha256Identity(input.sourceEventKey, input.identityEncoding),
    sourceRevision: sha256Identity(input.sourceRevision, input.identityEncoding),
    eventType: input.eventType,
    familyId: input.familyId,
    childId: input.childId,
    scopeKey: sha256Identity(input.scopeKey, input.identityEncoding),
    occurredAt: safeIso(input.occurredAt),
    detectedAt,
    privacyClass: input.privacyClass,
    fields: safeFields(input.eventType, input.fields),
    ...(safeWorkRef(input.workRef, input.source, input.eventType) ? { workRef: safeWorkRef(input.workRef, input.source, input.eventType) } : {}),
    contextRefs: Array.isArray(input.contextRefs) ? input.contextRefs.filter((ref) =>
      ref && ['day', 'task', 'grade'].includes(ref.kind) && typeof ref.id === 'string' && ref.id.trim()).map(({ kind, id }) => ({ kind, id: input.identityEncoding === 'sha256-v1' && /^[a-f0-9]{64}$/.test(id) ? id : sha(id) })) : [],
    ...(safeNavigationContext(input.navigationContext, input.source, input.eventType) ? { navigationContext: safeNavigationContext(input.navigationContext, input.source, input.eventType) } : {}),
  })
}

const sha256Identity = (value, encoding) => encoding === 'sha256-v1' && /^[a-f0-9]{64}$/.test(value) ? value : sha(value)

const safeFields = (eventType, fields) => {
  const result = {}
  if (!fields || typeof fields !== 'object') return result
  const allowedByType = {
    'grade.created': ['childName', 'subject', 'title', 'previousTitle', 'value', 'previousValue', 'occurredLabel'],
    'grade.changed': ['childName', 'subject', 'title', 'previousTitle', 'value', 'previousValue', 'occurredLabel'],
    'schedule.created': ['childName', 'subject', 'title', 'occurredLabel'],
    'schedule.changed': ['childName', 'subject', 'title', 'previousTitle', 'occurredLabel'],
    'schedule.cancelled': ['childName', 'subject', 'title', 'previousTitle', 'occurredLabel'],
    'homework.assigned': ['childName', 'subject', 'title', 'occurredLabel'],
    'homework.changed': ['childName', 'subject', 'title', 'previousTitle', 'occurredLabel'],
    'homework.cancelled': ['childName', 'subject', 'title', 'previousTitle', 'occurredLabel'],
    'upload.confirmed': ['childName', 'subject', 'title', 'previousTitle', 'occurredLabel', 'previousStatus'],
    'review.changed': ['childName', 'subject', 'title', 'previousTitle', 'occurredLabel', 'status', 'previousStatus', 'summary', 'nextStep', 'changeKind', 'answerResult', 'argumentResult', 'confirmed', 'focus'],
    'quiz.started': ['childName', 'subject', 'title', 'status'],
    'quiz.submitted': ['childName', 'subject', 'title', 'status'],
    'technical.probe': [],
    'education.daily-summary': ['when', 'summary', 'open', 'packing', 'sourceNote'],
  }
  for (const key of allowedByType[eventType] ?? []) {
    if (typeof fields[key] === 'string' && fields[key].trim()) result[key] = sanitizeField(fields[key]).slice(0, 500)
  }
  if(eventType.startsWith('grade.')){
    if(parseGradeContext(fields.gradeContext))result.gradeContext=fields.gradeContext
    if(typeof fields.previousAverage==='string'&&/^[1-5](?:\.\d{1,2})?$/.test(fields.previousAverage)&&Number(fields.previousAverage)<=5)result.previousAverage=fields.previousAverage
  }
  if (eventType === 'education.daily-summary' && typeof fields.open === 'string') {
    result.open = fields.open.split('\n').slice(0, 4).map(line => sanitizeField(line).slice(0, 220)).join('\n')
  }
  if(eventType==='review.changed'&&typeof fields.corrections==='string'&&fields.corrections.length<=6000){
    const lines=fields.corrections.split('\n')
    if(lines.length<=65&&lines.every(line=>line.length<=180))result.corrections=lines.map(sanitizeField).join('\n')
  }
  if (!['correct', 'incorrect', 'uncertain'].includes(result.answerResult)) delete result.answerResult
  if (!['sufficient', 'incomplete', 'not-shown', 'unreadable', 'not-required'].includes(result.argumentResult)) delete result.argumentResult
  for (const key of ['summary', 'nextStep', 'confirmed', 'focus']) if (typeof result[key] === 'string') result[key] = result[key].slice(0, 300)
  if (eventType === 'review.changed' && !['verified', 'needs-fix', 'partial', 'cannot-assess'].includes(result.status)) delete result.status
  if (eventType === 'review.changed' && !['verified', 'needs-fix', 'partial', 'cannot-assess'].includes(result.previousStatus)) delete result.previousStatus
  if (eventType === 'upload.confirmed' && result.previousStatus !== 'confirmed') delete result.previousStatus
  if (eventType === 'review.changed' && result.changeKind !== 'updated') delete result.changeKind
  if (eventType.startsWith('quiz.') && !['started', 'submitted', 'not_started'].includes(result.status)) delete result.status
  if (eventType.startsWith('grade.') && result.value && !/^[1-5](?:[+-])?$/.test(result.value.trim())) delete result.value
  if (eventType.startsWith('grade.') && result.previousValue && !/^[1-5](?:[+-])?$/.test(result.previousValue.trim())) delete result.previousValue
  return result
}

function safeWorkRef(value, source, eventType) {
  if (source !== 'firestore' || !['upload.confirmed', 'review.changed'].includes(eventType) || !value
    || value.kind !== 'day-task' || !/^[a-f0-9]{64}$/.test(value.id)
    || Object.keys(value).some((key) => !['kind', 'id'].includes(key))) return null
  return Object.freeze({ kind: 'day-task', id: value.id })
}

function safeNavigationContext(context, source, eventType) {
  if (source !== 'firestore' || eventType !== 'upload.confirmed' || !context || context.kind !== 'day'
    || !isValidEducationDayToken(context.dayToken)) return null
  const result = { kind: 'day', dayToken: context.dayToken }
  return Object.freeze(result)
}

function sanitizeField(value) {
  // eslint-disable-next-line no-control-regex -- Remove control bytes from untrusted display text.
  return value.replace(/[\u0000-\u001F\u007F]/g, ' ').replace(/https?:\/\/\S+/gi, '[ссылка скрыта]')
    .replace(/\b(?:token|secret|password|answer|key|ответы|ключ)[=: ]+\S+/gi, '[данные скрыты]').trim()
}

function safeIso(value) {
  if (typeof value !== 'string' && !(value instanceof Date)) return null
  const parsed = new Date(value)
  return Number.isNaN(parsed.valueOf()) ? null : parsed.toISOString()
}
