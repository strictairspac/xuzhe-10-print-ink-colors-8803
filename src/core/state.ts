import { fields, seedCans, seedRecords } from '../domain/records'
import { controls } from '../domain/controls'
import { readState, writeState, storageKey } from './storage'
import { createSnapshot } from './snapshots'
import { validateFields } from './validation'
import { availableWith, cancelInto, changeInto, quoteFor, reserveInto, seedCanStock } from './inventory'
import type {
  CancelOutcome, CanStock, ChangeOutcome, Item, Parameters, Reservation, ReserveInput, ReserveOutcome, Role, State,
} from './types'

function seedState(): State {
  const items = structuredClone(seedRecords)
  return {
    items,
    runs: [],
    handoffs: [],
    role: 'operator',
    cans: seedCanStock(items, seedCans),
    reservations: [],
    revision: 0,
  }
}

export function createWorkspace() {
  const stored = readState()
  let current: State = stored ? hydrate(stored) : seedState()
  const observers = new Set<() => void>()

  /** 旧版数据按墨罐名称登记，迁移为按墨样编号登记。 */
  function hydrate(state: State): State {
    const byName = new Map(seedRecords.map(item => [item.name, item.id]))
    const legacy = Object.fromEntries(Object.entries(state.cans).map(([key, amount]) => [byName.get(key) ?? key, amount]))
    const cans = seedCanStock(state.items, { ...seedCans, ...legacy })
    return { ...state, cans }
  }

  function publish(next: State) {
    current = next
    for (const refresh of observers) refresh()
  }

  function commit(next: State) {
    const error = writeState(next)
    if (!error) publish(next)
    return error
  }

  /**
   * 每次改动先从浏览器存储重读，避免另一标签页刚提交的扣减被旧快照覆盖。
   */
  async function withLock<T>(task: () => T): Promise<T> {
    const locks = typeof navigator !== 'undefined' ? navigator.locks : undefined
    if (!locks?.request) return task()
    return locks.request(storageKey + ':lock', task)
  }

  function mutate<T>(task: (state: State) => { next?: State; outcome: T }): T {
    const fresh = readState()
    const base = fresh ? hydrate({ ...fresh, role: current.role }) : current
    const { next, outcome } = task(base)
    if (next) {
      const final = { ...next, role: current.role, revision: base.revision + 1 }
      const error = writeState(final)
      if (error) throw new Error(error)
      publish(final)
    }
    return outcome
  }

  if (typeof window !== 'undefined') {
    window.addEventListener('storage', event => {
      if (event.key !== storageKey) return
      const fresh = readState()
      if (fresh) publish(hydrate({ ...fresh, role: current.role }))
    })
  }

  return {
    state: () => current,
    subscribe(refresh: () => void) {
      observers.add(refresh)
      return () => { observers.delete(refresh) }
    },
    role(role: Role) {
      const fresh = readState()
      const base = fresh ? hydrate({ ...fresh, role }) : { ...current, role }
      return commit(base)
    },
    save(source: Item) {
      if (current.role !== 'operator') return '当前身份仅可查看原始记录。'
      const item = { ...source, name: source.name.trim(), group: source.group.trim(), values: { ...source.values } }
      if (!item.name || !item.group) return '请填写记录名称和分组。'
      const error = validateFields(fields, item.values)
      if (error) return error
      try {
        return mutate(state => {
          if (!item.id) {
            const id = crypto.randomUUID()
            const cans = item.values.kind === '墨样' ? { ...state.cans, [id]: 0 } : state.cans
            return { next: { ...state, cans, items: [...state.items, { ...item, id }] }, outcome: '' }
          }
          const cans = item.values.kind === '墨样' ? { ...state.cans, [item.id]: state.cans[item.id] ?? 0 } : state.cans
          return { next: { ...state, cans, items: state.items.map(existing => existing.id === item.id ? item : existing) }, outcome: '' }
        })
      } catch {
        return '浏览器无法保存本次更改，请释放存储空间后重试，或先导出交接凭证。'
      }
    },
    remove(id: string) {
      if (current.role !== 'operator') return '当前身份仅可查看原始记录。'
      try {
        return mutate(state => {
          const cans = { ...state.cans }
          delete cans[id]
          return { next: { ...state, cans, items: state.items.filter(item => item.id !== id) }, outcome: '' }
        })
      } catch {
        return '浏览器无法保存本次更改，请释放存储空间后重试，或先导出交接凭证。'
      }
    },
    run(parameters: Parameters, scenario: string, selected: string[]) {
      if (current.role === 'reader') return '访客仅可查看已有结论。'
      const items = current.items.filter(item => selected.includes(item.id))
      if (!items.length) return '请至少选择一条记录。'
      const error = validateFields(controls, parameters)
      if (error) return error
      try {
        return mutate(state => {
          const chosen = state.items.filter(item => selected.includes(item.id))
          if (!chosen.length) throw new Error('请至少选择一条记录。')
          const run = createSnapshot(state.items, chosen, parameters, scenario, state.cans)
          return { next: { ...state, runs: [run, ...state.runs] }, outcome: '' }
        })
      } catch {
        return '演算未完成，请检查当前输入和参数。'
      }
    },
    sign(runId: string, note: string) {
      if (current.role !== 'reviewer') return '请切换到复核员后签发。'
      if (!note.trim()) return '请填写交接说明。'
      if (!current.runs.some(run => run.id === runId)) return '这份演算记录已经不存在。'
      if (current.handoffs.some(handoff => handoff.runId === runId)) return '这份记录已签发。'
      try {
        return mutate(state => {
          if (!state.runs.some(run => run.id === runId)) throw new Error('missing')
          if (state.handoffs.some(handoff => handoff.runId === runId)) throw new Error('signed')
          const handoffs = [{ runId, at: new Date().toISOString(), note: note.trim() }, ...state.handoffs]
          return { next: { ...state, handoffs }, outcome: '' }
        })
      } catch {
        return '签发未保存，请重试。'
      }
    },
    async reserve(input: ReserveInput): Promise<ReserveOutcome> {
      if (current.role === 'reader') return { status: 'error', message: '访客仅可查看留墨记录。' }
      try {
        return await withLock(() => mutate(state => reserveInto(state, input)))
      } catch {
        return { status: 'error', message: '留墨未保存，请重试。' }
      }
    },
    async change(reservationId: string, requestId: string, prime: string, second: string): Promise<ChangeOutcome> {
      if (current.role === 'reader') return { status: 'error', message: '访客仅可查看留墨记录。' }
      try {
        return await withLock(() => mutate(state => changeInto(state, reservationId, requestId, prime, second)))
      } catch {
        return { status: 'error', message: '换配未保存，请重试。' }
      }
    },
    async cancel(reservationId: string): Promise<CancelOutcome> {
      if (current.role === 'reader') return { status: 'error', message: '访客仅可查看留墨记录。' }
      try {
        return await withLock(() => mutate(state => cancelInto(state, reservationId)))
      } catch {
        return { status: 'error', message: '取消未保存，请重试。' }
      }
    },
    quote(reservationId: string) {
      const fresh = readState() ?? current
      return quoteFor(hydrate({ ...fresh, role: current.role }), reservationId)
    },
    availability(own?: Reservation) {
      const fresh = readState() ?? current
      return availableWith(fresh.cans, own)
    },
    reservation(id: string): Reservation | undefined {
      return current.reservations.find(row => row.id === id)
    },
    stock(cans: CanStock) {
      if (current.role !== 'operator') return '当前身份仅可查看墨罐库存。'
      return mutate(state => {
        const next: CanStock = { ...state.cans }
        for (const [id, amount] of Object.entries(cans)) {
          if (state.items.some(item => item.id === id && item.values.kind === '墨样')) next[id] = amount
        }
        return { next: { ...state, cans: next }, outcome: '' }
      })
    },
  }
}

export const workspace = createWorkspace()
