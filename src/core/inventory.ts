import { canFit, rankPairs } from '../domain/analysis'
import type {
  CancelOutcome, CanStock, ChangeOutcome, Item, PairOption, Parameters, Reservation,
  ReserveConflict, ReserveInput, ReserveOutcome, State,
} from './types'

/** 墨罐库存按墨样记录编号登记；同一记录即同一罐。 */
export function seedCanStock(items: Item[], fallback: Record<string, number>): CanStock {
  const ids = items.filter(item => item.values.kind === '墨样').map(item => item.id)
  return Object.fromEntries([...new Set(ids)].map(id => [id, Math.max(0, fallback[id] ?? 0)]))
}

/** 当前余量；传入本单时先把它已扣的墨量算回来，用于换配复核。 */
export function availableWith(cans: CanStock, own?: Reservation): CanStock {
  const result: CanStock = { ...cans }
  if (own && own.status === 'active') {
    result[own.prime] = (result[own.prime] ?? 0) + own.primeNeed
    result[own.second] = (result[own.second] ?? 0) + own.secondNeed
  }
  return result
}

function needsOf(parameters: Parameters) {
  return {
    prime: Math.max(0, Number(parameters.primeNeed) || 0),
    second: Math.max(0, Number(parameters.secondNeed) || 0),
  }
}

function findOption(items: Item[], parameters: Parameters, available: CanStock, prime: string, second: string, inputs?: string[]) {
  return rankPairs(items, parameters, available, inputs).find(pair => pair.primeId === prime && pair.secondId === second)
}

function describeAvailable(available: CanStock, pair: PairOption) {
  return `${pair.primeName} 余 ${(available[pair.primeId] ?? 0).toFixed(2)}、${pair.secondName} 余 ${(available[pair.secondId] ?? 0).toFixed(2)}`
}

function conflictOf(
  items: Item[], parameters: Parameters, available: CanStock, pair: PairOption, message: string, inputs?: string[],
): ReserveConflict {
  const needs = needsOf(parameters)
  const alternatives = rankPairs(items, parameters, available, inputs)
    .filter(option => canFit(option, needs))
    .slice(0, 6)
  return { status: 'conflict', message, alternatives, attempted: pair, available: { ...available } }
}

function amountError(primeNeed: number, secondNeed: number) {
  if (!Number.isFinite(primeNeed) || !Number.isFinite(secondNeed)) return '请填写主副墨用量。'
  if (primeNeed <= 0 || secondNeed <= 0) return '主墨和副墨用量都需要大于 0。'
  if (primeNeed > 500 || secondNeed > 500) return '单笔留墨用量过大，请核对罐数。'
  return ''
}

export function reserveInto(state: State, input: ReserveInput): { next?: State; outcome: ReserveOutcome } {
  const existing = state.reservations.find(row => row.requestId === input.requestId)
  if (existing) {
    return {
      outcome: {
        status: 'duplicate',
        message: existing.status === 'active' ? '这笔留墨已确认，未重复扣减。' : '这笔留墨单已取消，未重复扣减。',
        reservation: existing,
      },
    }
  }
  const poster = input.poster.trim()
  if (!poster) return { outcome: { status: 'error', message: '请填写海报单号。' } }
  const amount = amountError(input.primeNeed, input.secondNeed)
  if (amount) return { outcome: { status: 'error', message: amount } }
  const available = availableWith(state.cans)
  const pair = findOption(state.items, input.parameters, available, input.prime, input.second, input.inputs)
  if (!pair) return { outcome: { status: 'error', message: '该搭配未通过色差或对比筛选，请重新试算。' } }
  if (!canFit(pair, { prime: input.primeNeed, second: input.secondNeed })) {
    return {
      outcome: conflictOf(
        state.items, input.parameters, available, pair,
        `现存量不足（${describeAvailable(available, pair)}）。已按现存量重算备选，换墨需再确认。`,
        input.inputs,
      ),
    }
  }
  const now = new Date().toISOString()
  const reservation: Reservation = {
    id: crypto.randomUUID(),
    requestId: input.requestId,
    poster,
    stock: input.stock,
    prime: input.prime,
    second: input.second,
    primeNeed: input.primeNeed,
    secondNeed: input.secondNeed,
    parameters: { ...input.parameters },
    inputs: [...input.inputs],
    at: now,
    updatedAt: now,
    status: 'active',
  }
  const next: State = {
    ...state,
    cans: {
      ...state.cans,
      [pair.primeId]: (state.cans[pair.primeId] ?? 0) - input.primeNeed,
      [pair.secondId]: (state.cans[pair.secondId] ?? 0) - input.secondNeed,
    },
    reservations: [reservation, ...state.reservations],
  }
  return {
    next,
    outcome: {
      status: 'ok',
      message: `已留墨 ${reservation.poster}：${pair.primeName} ${input.primeNeed} 罐 + ${pair.secondName} ${input.secondNeed} 罐，两罐已同步扣减。`,
      reservation,
    },
  }
}

export function quoteFor(state: State, reservationId: string) {
  const reservation = state.reservations.find(row => row.id === reservationId)
  if (!reservation) return { options: [] as PairOption[], message: '留墨单不存在或已移除。' }
  if (reservation.status !== 'active') return { reservation, options: [] as PairOption[], message: '该留墨单已取消，无法换配。' }
  const available = availableWith(state.cans, reservation)
  const needs = { prime: reservation.primeNeed, second: reservation.secondNeed }
  return {
    reservation,
    available,
    options: rankPairs(state.items, reservation.parameters, available, reservation.inputs)
      .filter(option => canFit(option, needs)).slice(0, 8),
  }
}

export function changeInto(
  state: State, reservationId: string, requestId: string, prime: string, second: string,
): { next?: State; outcome: ChangeOutcome } {
  const reservation = state.reservations.find(row => row.id === reservationId)
  if (!reservation) return { outcome: { status: 'error', message: '留墨单不存在或已移除。' } }
  if (reservation.status !== 'active') return { outcome: { status: 'error', message: '该留墨单已取消，无法换配。' } }
  if (reservation.lastRequestId === requestId) {
    return { outcome: { status: 'ok', message: '这次换配已确认，未重复扣减。', reservation } }
  }
  const available = availableWith(state.cans, reservation)
  const pair = findOption(state.items, reservation.parameters, available, prime, second, reservation.inputs)
  if (!pair) return { outcome: { status: 'error', message: '新搭配未通过色差或对比筛选，原单保留。' } }
  const needs = { prime: reservation.primeNeed, second: reservation.secondNeed }
  if (!canFit(pair, needs)) {
    // 备选在算回本单后的余量里评，够用的同时也要与目标搭配同样达线。
    const alternatives = rankPairs(state.items, reservation.parameters, available, reservation.inputs)
      .filter(option => canFit(option, needs) && (option.primeId !== prime || option.secondId !== second))
      .slice(0, 6)
    return {
      outcome: {
        status: 'conflict',
        message: `新搭配余量不足（${describeAvailable(available, pair)}）。原单保留，可改选备选或继续按原单领墨。`,
        alternatives,
        attempted: pair,
        available: { ...available },
      },
    }
  }
  const cans: CanStock = { ...state.cans }
  cans[reservation.prime] = (cans[reservation.prime] ?? 0) + reservation.primeNeed
  cans[reservation.second] = (cans[reservation.second] ?? 0) + reservation.secondNeed
  cans[pair.primeId] = (cans[pair.primeId] ?? 0) - reservation.primeNeed
  cans[pair.secondId] = (cans[pair.secondId] ?? 0) - reservation.secondNeed
  const updated: Reservation = {
    ...reservation,
    prime: pair.primeId,
    second: pair.secondId,
    lastRequestId: requestId,
    updatedAt: new Date().toISOString(),
  }
  return {
    next: { ...state, cans, reservations: state.reservations.map(row => row.id === reservationId ? updated : row) },
    outcome: { status: 'ok', message: `已换配为 ${pair.primeName} × ${pair.secondName}，本单原墨量已算回后重扣。`, reservation: updated },
  }
}

export function cancelInto(state: State, reservationId: string): { next?: State; outcome: CancelOutcome } {
  const reservation = state.reservations.find(row => row.id === reservationId)
  if (!reservation) return { outcome: { status: 'error' as const, message: '留墨单不存在或已移除。' } }
  if (reservation.status === 'cancelled') return { outcome: { status: 'ok' as const, message: '本单已取消，未重复退墨。' } }
  const cans: CanStock = { ...state.cans }
  cans[reservation.prime] = (cans[reservation.prime] ?? 0) + reservation.primeNeed
  cans[reservation.second] = (cans[reservation.second] ?? 0) + reservation.secondNeed
  const updated: Reservation = { ...reservation, status: 'cancelled', updatedAt: new Date().toISOString() }
  return {
    next: { ...state, cans, reservations: state.reservations.map(row => row.id === reservationId ? updated : row) },
    outcome: { status: 'ok' as const, message: `已取消 ${reservation.poster}，只退回本单 ${reservation.primeNeed} + ${reservation.secondNeed} 罐。` },
  }
}
