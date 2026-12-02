import { evaluate } from '../domain/analysis'
import type { CanStock, Item, Parameters, Snapshot } from './types'

export function createSnapshot(items: Item[], selected: Item[], values: Parameters, scenario: string, cans: CanStock): Snapshot {
  const inputs = selected.map(item => item.name + ' · ' + item.id)
  const parameters = { ...values }
  return {
    id: crypto.randomUUID(),
    at: new Date().toISOString(),
    scenario, parameters, inputs,
    result: evaluate(items, parameters, cans, selected.map(item => item.id)),
  }
}
