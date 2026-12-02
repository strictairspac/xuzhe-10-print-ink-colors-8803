import { useState } from 'react'
import { Link } from 'react-router-dom'
import { meta } from '../core/workspace'
import { controls, scenarios } from '../domain/controls'
import { evaluate } from '../domain/analysis'
import { useWorkspace, workspace } from '../store'
import { Button } from '../library'
import FieldInput from '../components/FieldInput'
import ResultPanel from '../components/ResultPanel'
import ScenarioPicker from '../components/ScenarioPicker'
import SectionHead from '../components/SectionHead'
import NewReservation from '../components/NewReservation'
import ReservationList from '../components/ReservationList'
import CanInventory from '../components/CanInventory'

export default function Workbench() {
  const { items, role, runs, cans, reservations } = useWorkspace()
  const [scenarioIndex, setScenario] = useState(0)
  const [values, setValues] = useState({ ...scenarios[0].values })
  const [excluded, setExcluded] = useState<string[]>([])
  const [error, setError] = useState('')
  function choose(index: number) {
    setScenario(index)
    setValues({ ...scenarios[index].values })
    setError('')
  }
  function toggle(id: string) {
    setExcluded(excluded.includes(id) ? excluded.filter(value => value !== id) : [...excluded, id])
  }
  const chosen = items.filter(item => !excluded.includes(item.id))
  const trial = chosen.length ? evaluate(items, values, cans, chosen.map(item => item.id)) : undefined
  return <main>
    <SectionHead title={meta.modules[2]} hint="选择方案与输入记录试算；只推荐颜色达线且两罐余量够的搭配。" />
    <div className="work-grid">
      <form className="panel" noValidate onSubmit={event => {
        event.preventDefault()
        setError(workspace.run(values, scenarios[scenarioIndex].name, chosen.map(item => item.id)))
      }}>
        <h2>演算方案</h2><ScenarioPicker active={scenarioIndex} onChoose={choose} />
        <div className="form-grid compact">
          {controls.map(field => <FieldInput key={field.key} field={field} value={values[field.key] ?? ''}
            onValue={value => setValues({ ...values, [field.key]: value })} />)}
        </div>
        <fieldset className="checklist"><legend>输入记录</legend>
          {items.map(item => <label key={item.id}><input type="checkbox" checked={!excluded.includes(item.id)} onChange={() => toggle(item.id)} />{item.name}</label>)}
        </fieldset>
        <div className="actions"><Button primary type="submit" disabled={role === 'reader'}>{meta.action}</Button>
          {runs.length > 0 && <Link className="app-link" to="/handoff">转到{meta.modules[3]}</Link>}
        </div>
        <small className="muted">改参数或记录会即时试算；点击“{meta.action}”才写入演算历史。</small>
        {error && <p className="feedback" role="alert">{error}</p>}
      </form>
      {trial ? <div className="result-stack">
        <ResultPanel result={trial} />
        <NewReservation key={JSON.stringify(values)} parameters={values} inputs={chosen.map(item => item.id)} options={trial.options ?? []} role={role} />
      </div> : <section className="panel"><h2>等待演算</h2><p>{meta.method}</p></section>}
    </div>
    <div className="work-grid lower-grid">
      <CanInventory items={items} cans={cans} reservations={reservations} editable={role === 'operator'} onSave={workspace.stock} />
      <ReservationList items={items} role={role} />
    </div>
  </main>
}
