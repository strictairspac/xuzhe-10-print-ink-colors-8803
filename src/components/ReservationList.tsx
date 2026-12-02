import { useState } from 'react'
import type { Item, PairOption, Reservation, Role } from '../core/types'
import { useWorkspace, workspace } from '../store'
import { Button, StatusPill } from '../library'

type Props = { items: Item[]; role: Role }

function optionKey(option: PairOption) {
  return option.primeId + '+' + option.secondId
}

function nameOf(items: Item[], id: string) {
  return items.find(item => item.id === id)?.name ?? id
}

export default function ReservationList({ items, role }: Props) {
  const { reservations } = useWorkspace()
  const [openId, setOpenId] = useState('')
  const [requestId, setRequestId] = useState('')
  const [choice, setChoice] = useState('')
  const [feedback, setFeedback] = useState<{ tone: 'good' | 'warn'; text: string }>()
  const [conflict, setConflict] = useState('')
  const sorted = [...reservations].sort((a, b) => b.at.localeCompare(a.at))
  const quote = openId ? workspace.quote(openId) : undefined
  const openRow = sorted.find(row => row.id === openId)
  const option = quote?.options.find(row => optionKey(row) === choice) ?? quote?.options[0]

  function open(id: string) {
    setOpenId(id)
    setRequestId(crypto.randomUUID())
    setChoice('')
    setFeedback(undefined)
    setConflict('')
  }

  async function change(id: string, prime: string, second: string, request: string) {
    if (!prime || !second) return
    const outcome = await workspace.change(id, request, prime, second)
    if (outcome.status === 'ok') {
      setConflict('')
      setFeedback({ tone: 'good', text: outcome.message })
      setRequestId(crypto.randomUUID())
      setChoice('')
      return
    }
    if (outcome.status === 'conflict') {
      setConflict(id)
      setRequestId(crypto.randomUUID())
      setFeedback({ tone: 'warn', text: outcome.message })
      return
    }
    setFeedback({ tone: 'warn', text: outcome.message })
  }

  return <section className="panel">
    <div className="actions panel-title"><h2>留墨记录</h2>
      <StatusPill tone={sorted.some(row => row.status === 'active') ? 'good' : 'neutral'}>
        {sorted.filter(row => row.status === 'active').length} 笔在留
      </StatusPill></div>
    {!sorted.length && <p className="muted">还没有留墨记录。先在左侧试算并确认一笔。</p>}
    <div className="run-list">{sorted.map(row => <div className="reserve-row" key={row.id} data-status={row.status}>
      <button className="reserve-head" aria-expanded={openId === row.id} onClick={() => openId === row.id ? setOpenId('') : open(row.id)}>
        <strong>{row.poster} · {nameOf(items, row.prime)} × {nameOf(items, row.second)}</strong>
        <small>{row.primeNeed} + {row.secondNeed} 罐 · {row.stock}</small>
      </button>
      <StatusPill tone={row.status === 'active' ? 'good' : 'neutral'}>{row.status === 'active' ? '在留' : '已取消'}</StatusPill>
      {openId === row.id && <div className="reserve-body">
        {row.status === 'active' ? <>
          <p className="compact-note">换配会先算回本单已扣的墨量，再按新搭配复核余量；新搭配留不下则原单保留，可继续按原单领墨。</p>
          {quote?.message && <p className="feedback" role="alert">{quote.message}</p>}
          <div className="option-list" role="radiogroup" aria-label="换配备选">
            {quote?.options.map(optionRow => <label key={optionKey(optionRow)} className="option-row" data-active={Boolean(option && optionKey(option) === optionKey(optionRow))}>
              <input type="radio" name={'change-' + row.id} checked={Boolean(option && optionKey(option) === optionKey(optionRow))}
                onChange={() => setChoice(optionKey(optionRow))} />
              <span className="option-name">{optionRow.primeName} × {optionRow.secondName}</span>
              <small>{optionRow.primeAvailable.toFixed(2)} / {optionRow.secondAvailable.toFixed(2)} 罐可用</small>
            </label>)}
            {!quote?.options.length && <p className="muted">算回本单墨量后仍没有余量够的搭配，可继续按原单领墨。</p>}
          </div>
          {conflict === row.id && <p className="compact-note"><strong>原单未变，可继续按原单领墨；改选上方的其他搭配后再点“确认换配”。</strong></p>}
          <div className="actions action-row">
            <Button disabled={role === 'reader' || !option} onClick={() => option && void change(row.id, option.primeId, option.secondId, requestId)}>确认换配</Button>
            <Button disabled={role === 'reader'} onClick={async () => {
              const outcome = await workspace.cancel(row.id)
              setFeedback({ tone: outcome.status === 'ok' ? 'good' : 'warn', text: outcome.message })
            }}>取消留墨</Button>
          </div>
        </> : <p className="compact-note">本单已取消，只退回了本单用量。取消不会改动其他留墨单。</p>}
        {feedback && <p className={feedback.tone === 'good' ? 'feedback good' : 'feedback'} role={feedback.tone === 'warn' ? 'alert' : 'status'}>{feedback.text}</p>}
      </div>}
    </div>)}</div>
    {openRow && openRow.status === 'active' && <small className="muted">取消只退本单用量，不动其他留墨单。</small>}
  </section>
}
