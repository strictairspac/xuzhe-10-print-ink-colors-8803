export type InputValue = string | number
export type Field = { key: string; label: string; type: 'number' | 'text' | 'select'; unit?: string; min?: number; max?: number; step?: number; options?: string[] }
export type Item = { id: string; name: string; group: string; values: Record<string, InputValue>; note: string }
export type Scenario = { name: string; description: string; values: Record<string, InputValue> }
export type Tone = 'good' | 'warn' | 'neutral'
export type Finding = { id: string; title: string; detail: string; value: string; tone: Tone }
export type Metric = { label: string; value: string; detail: string }
export type Mark = { label: string; value: number; limit?: number; group?: string }
export type Plot = { title: string; unit: string; marks: Mark[]; variant: 'bars' | 'line' | 'range' | 'matrix' | 'stack' }
export type Pick = { prime: string; second: string; primeName: string; secondName: string; primeNeed: number; secondNeed: number }
export type Result = { headline: string; summary: string; metrics: Metric[]; findings: Finding[]; plot: Plot; pick?: Pick; options?: PairOption[] }
export type Parameters = Record<string, InputValue>

export type Role = 'operator' | 'reviewer' | 'reader'
export type Snapshot = { id: string; at: string; scenario: string; parameters: Parameters; inputs: string[]; result: Result }
export type Handoff = { runId: string; at: string; note: string }

export type CanStock = Record<string, number>
export type ReservationStatus = 'active' | 'cancelled'
export type Reservation = {
  id: string
  requestId: string
  poster: string
  stock: string
  prime: string
  second: string
  primeNeed: number
  secondNeed: number
  parameters: Parameters
  inputs: string[]
  at: string
  updatedAt: string
  status: ReservationStatus
  lastRequestId?: string
}
export type State = { items: Item[]; runs: Snapshot[]; handoffs: Handoff[]; role: Role; cans: CanStock; reservations: Reservation[]; revision: number }

export type PairOption = {
  primeId: string
  primeName: string
  secondId: string
  secondName: string
  primeDistance: number
  ratio: number
  separation: number
  primeAvailable: number
  secondAvailable: number
}

export type ReserveInput = {
  requestId: string
  poster: string
  stock: string
  prime: string
  second: string
  primeNeed: number
  secondNeed: number
  parameters: Parameters
  inputs: string[]
}

export type ReserveConflict = {
  status: 'conflict'
  message: string
  alternatives: PairOption[]
  attempted: PairOption
  available: Record<string, number>
}

export type ReserveOutcome =
  | { status: 'ok'; message: string; reservation: Reservation }
  | { status: 'duplicate'; message: string; reservation: Reservation }
  | ReserveConflict
  | { status: 'error'; message: string }

export type QuoteOutcome =
  | { status: 'ok'; reservation: Reservation; options: PairOption[] }
  | { status: 'error'; message: string }

export type ChangeOutcome =
  | { status: 'ok'; message: string; reservation: Reservation }
  | ReserveConflict
  | { status: 'error'; message: string }

export type CancelOutcome = { status: 'ok' | 'error'; message: string }
