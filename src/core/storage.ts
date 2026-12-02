import { meta } from './workspace'
import type { State } from './types'

export const storageKey = meta.slug + ':workspace:v1'

export function normalizeState(data: unknown): State | undefined {
  if (!data || typeof data !== 'object') return
  const raw = data as Record<string, unknown>
  if (!Array.isArray(raw.items) || !Array.isArray(raw.runs) || !Array.isArray(raw.handoffs)) return
  if (!['operator', 'reviewer', 'reader'].includes(raw.role as string)) return
  const cans = raw.cans && typeof raw.cans === 'object' ? raw.cans as Record<string, unknown> : {}
  const reservations = Array.isArray(raw.reservations) ? raw.reservations as State['reservations'] : []
  return {
    items: raw.items as State['items'],
    runs: raw.runs as State['runs'],
    handoffs: raw.handoffs as State['handoffs'],
    role: raw.role as State['role'],
    cans: Object.fromEntries(Object.entries(cans).map(([name, amount]) => [name, Math.max(0, Number(amount) || 0)])),
    reservations: reservations.filter(row => row && typeof row.id === 'string'),
    revision: Math.max(0, Number(raw.revision) || 0),
  }
}

export function readState(): State | undefined {
  try {
    return normalizeState(JSON.parse(localStorage.getItem(storageKey) ?? 'null'))
  } catch {
    return undefined
  }
}

export function writeState(state: State) {
  try {
    localStorage.setItem(storageKey, JSON.stringify(state))
    return ''
  } catch {
    return '浏览器无法保存本次更改，请释放存储空间后重试，或先导出交接凭证。'
  }
}
