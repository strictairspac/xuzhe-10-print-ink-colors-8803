import { useEffect, useState } from 'react'
import type { CanStock, Item, Reservation } from '../core/types'
import { Button, StatusPill } from '../library'

type Props = {
  items: Item[]
  cans: CanStock
  reservations: Reservation[]
  editable: boolean
  onSave: (cans: CanStock) => string
}

export function reservedBy(reservations: Reservation[], inkId: string) {
  return reservations.filter(row => row.status === 'active').reduce((sum, row) =>
    sum + (row.prime === inkId ? row.primeNeed : 0) + (row.second === inkId ? row.secondNeed : 0), 0)
}

export default function CanInventory({ items, cans, reservations, editable, onSave }: Props) {
  const inks = items.filter(item => item.values.kind === '墨样')
  const [draft, setDraft] = useState<CanStock>({ ...cans })
  const [error, setError] = useState('')
  const [saved, setSaved] = useState(false)
  const dirty = inks.some(item => (draft[item.id] ?? 0) !== (cans[item.id] ?? 0))

  // 留墨或另一标签页改动库存后，未编辑的草稿跟随最新余量。
  useEffect(() => {
    if (!dirty) setDraft({ ...cans })
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cans])

  function change(id: string, raw: string) {
    setSaved(false)
    setDraft(current => ({ ...current, [id]: raw.trim() === '' ? 0 : Number(raw) }))
  }

  return <section className="panel">
    <div className="actions panel-title">
      <h2>墨罐库存</h2>
      <StatusPill tone={editable ? 'neutral' : 'warn'}>{editable ? '可登记余量' : '仅查看'}</StatusPill>
    </div>
    <p className="muted compact-note">余量以罐为单位，登记的是当前可领数量；已留墨已从余量中扣除。</p>
    <div className="table-scroll">
      <table aria-label="墨罐库存">
        <thead><tr><th scope="col">墨样</th><th scope="col">底纸批次</th><th scope="col">已留墨</th><th scope="col">余量</th></tr></thead>
        <tbody>{inks.map(item => <tr key={item.id}>
          <th scope="row">{item.name}<small> · {item.id}</small></th>
          <td>{item.values.stock}</td>
          <td>{reservedBy(reservations, item.id).toFixed(2)}</td>
          <td>{editable
            ? <input className="stock-input" type="number" min={0} step={0.1} aria-label={item.name + ' 余量'}
                value={draft[item.id] ?? 0} onChange={event => change(item.id, event.target.value)} />
            : <strong>{(cans[item.id] ?? 0).toFixed(2)}</strong>}</td>
        </tr>)}</tbody>
      </table>
    </div>
    {editable && <div className="actions action-row">
      <Button primary disabled={!dirty} onClick={() => {
        const invalid = inks.find(item => !Number.isFinite(draft[item.id]) || draft[item.id] < 0)
        if (invalid) { setError('余量需为不小于 0 的数值。'); setSaved(false); return }
        const message = onSave({ ...cans, ...draft })
        setError(message)
        setSaved(!message)
      }}>保存库存</Button>
      <Button disabled={!dirty} onClick={() => { setDraft({ ...cans }); setError(''); setSaved(false) }}>还原</Button>
      {saved && <small>库存已保存。</small>}
    </div>}
    {error && <p className="feedback" role="alert">{error}</p>}
  </section>
}
