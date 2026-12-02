import { useState } from 'react'
import type { PairOption, Parameters, Reservation, ReserveConflict, Role } from '../core/types'
import { workspace } from '../store'
import { Button, StatusPill } from '../library'

type Props = { parameters: Parameters; inputs: string[]; options: PairOption[]; role: Role }

function optionKey(option: PairOption) {
  return option.primeId + '+' + option.secondId
}

export default function NewReservation({ parameters, inputs, options, role }: Props) {
  const needs = {
    prime: Math.max(0, Number(parameters.primeNeed) || 0),
    second: Math.max(0, Number(parameters.secondNeed) || 0),
  }
  const [poster, setPoster] = useState('')
  /** null 表示跟随推荐的首选；手动选过就固定，消失时必须重新确认。 */
  const [selected, setSelected] = useState<string | null>(null)
  const [requestId, setRequestId] = useState(() => crypto.randomUUID())
  const [conflict, setConflict] = useState<ReserveConflict>()
  const [feedback, setFeedback] = useState<{ tone: 'good' | 'warn'; text: string }>()
  const [confirmed, setConfirmed] = useState<Reservation>()
  const [busy, setBusy] = useState(false)
  const option = selected ? options.find(row => optionKey(row) === selected) : options[0]
  const vanished = Boolean(selected) && !confirmed && !options.some(row => optionKey(row) === selected)
  const duplicate = confirmed?.requestId === requestId

  function restart() {
    setRequestId(crypto.randomUUID())
    setConflict(undefined)
    setFeedback(undefined)
    setConfirmed(undefined)
  }

  async function submit(request: string) {
    if (!option || busy) return
    setBusy(true)
    const outcome = await workspace.reserve({
      requestId: request,
      poster,
      stock: String(parameters.stock ?? ''),
      prime: option.primeId,
      second: option.secondId,
      primeNeed: needs.prime,
      secondNeed: needs.second,
      parameters,
      inputs,
    })
    setBusy(false)
    if (outcome.status === 'ok' || outcome.status === 'duplicate') {
      setConflict(undefined)
      setConfirmed(outcome.reservation)
      setFeedback({ tone: outcome.status === 'ok' ? 'good' : 'warn', text: outcome.message })
      return
    }
    if (outcome.status === 'conflict') {
      setConflict(outcome)
      setSelected(null)
      setFeedback({ tone: 'warn', text: outcome.message })
      return
    }
    setFeedback({ tone: 'warn', text: outcome.message })
  }

  return <section className="panel reserve-panel">
    <div className="actions panel-title"><h2>确认留墨</h2>
      <StatusPill tone={option ? 'good' : 'warn'}>{option ? '可留墨' : '待定搭配'}</StatusPill></div>
    <label className="field"><span>海报单号</span><input value={poster} placeholder="例如 H-1207"
      onChange={event => { setPoster(event.target.value); restart() }} /></label>
    <p className="compact-note">主墨 {needs.prime} 罐 · 副墨 {needs.second} 罐。确认后两罐一起扣减；同一笔留墨重试不会重复扣减。</p>
    <div className="option-list" role="radiogroup" aria-label="可留墨搭配">
      {!options.length && <p className="muted">当前余量下没有既达线又够用的搭配。可减少用量、补登库存或调整参数。</p>}
      {options.map(row => <label key={optionKey(row)} className="option-row" data-active={Boolean(option && optionKey(option) === optionKey(row))}>
        <input type="radio" name="reserve-pick" checked={Boolean(option && optionKey(option) === optionKey(row))}
          onChange={() => { setSelected(optionKey(row)); restart() }} />
        <span className="option-name">{row.primeName} × {row.secondName}</span>
        <small>{row.primeAvailable.toFixed(2)} / {row.secondAvailable.toFixed(2)} 罐可用</small>
      </label>)}
    </div>
    {vanished && <div className="conflict" role="alert">
      <h3>原先选定的搭配已不够余量</h3>
      <p>库存或用量刚发生变化，换墨需要重新确认。请改选下方推荐搭配，或调整用量后再试。</p>
      <Button onClick={() => { setSelected(null); restart() }}>改用推荐搭配</Button>
    </div>}
    {conflict && <div className="conflict" role="alert">
      <h3>现存量不足，已按余量重算备选</h3>
      <p>{conflict.message}</p>
      <ul className="option-list plain">
        {conflict.alternatives.map(row => <li key={optionKey(row)} className="option-row">
          <span className="option-name">{row.primeName} × {row.secondName}</span>
          <small>{row.primeAvailable.toFixed(2)} / {row.secondAvailable.toFixed(2)} 罐可用</small>
          <Button className="small-button" disabled={busy} onClick={() => {
            setSelected(optionKey(row))
            setRequestId(crypto.randomUUID())
            setConflict(undefined)
            setConfirmed(undefined)
            setFeedback({ tone: 'warn', text: `已改为 ${row.primeName} × ${row.secondName}，请再次确认留墨。` })
          }}>改选此搭配</Button>
        </li>)}
        {!conflict.alternatives.length && <li className="muted">没有够余量的替代搭配。</li>}
      </ul>
      <Button onClick={() => { setConflict(undefined); setFeedback(undefined) }}>暂不留墨</Button>
    </div>}
    {feedback && <p className={feedback.tone === 'good' ? 'feedback good' : 'feedback'} role={feedback.tone === 'warn' ? 'alert' : 'status'}>{feedback.text}</p>}
    <div className="actions action-row">
      <Button primary disabled={role === 'reader' || busy || !option || duplicate || Boolean(conflict) || vanished}
        onClick={() => void submit(requestId)}>
        {busy ? '提交中…' : duplicate ? '本笔已留墨' : '确认留墨'}
      </Button>
      {duplicate && <Button onClick={() => { setConfirmed(undefined); setSelected(null); setFeedback(undefined); setRequestId(crypto.randomUUID()) }}>再留一笔</Button>}
      {role === 'reader' && <small>访客仅可查看。</small>}
      {conflict && <small>请改选备选搭配并再次确认；原搭配余量不够，暂不能按原样领墨。</small>}
      {vanished && <small>请先改用推荐搭配或调整用量。</small>}
    </div>
  </section>
}
