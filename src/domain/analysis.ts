import type { Item, Parameters, Result } from '../core/types'

type Lab = { l: number; a: number; b: number }

function sample(values: Parameters): Lab {
  return { l: Math.min(100, Math.max(0, Number(values.l) || 0)), a: Number(values.a) || 0, b: Number(values.b) || 0 }
}

function delta(x: Lab, y: Lab) {
  return Math.hypot(x.l - y.l, x.a - y.a, x.b - y.b)
}

function reflectance(lightness: number) {
  return lightness > 8 ? ((lightness + 16) / 116) ** 3 : lightness / (24389 / 27)
}

function contrast(x: Lab, y: Lab) {
  const a = reflectance(x.l)
  const b = reflectance(y.l)
  return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05)
}

export function evaluate(items: Item[], parameters: Parameters): Result {
  const target = sample(parameters)
  const inStock = items.filter(item => item.values.stock === parameters.stock)
  const unprinted = inStock.find(item => item.values.kind === '底纸')
  const paper = unprinted ? sample(unprinted.values) : null
  const tolerance = Math.max(0, Number(parameters.tolerance) || 0)
  const paperLimit = Math.max(1, Number(parameters.paper) || 1)
  const pairLimit = Math.max(1, Number(parameters.pair) || 1)
  const ink = inStock.filter(item => item.values.kind === '墨样').map(item => {
    const color = sample(item.values)
    return { item, color, distance: delta(color, target), substrate: paper ? contrast(color, paper) : 0 }
  }).sort((a, b) => a.distance - b.distance || a.item.id.localeCompare(b.item.id))
  const ranked = ink.filter(prime => prime.distance <= tolerance && prime.substrate >= paperLimit)
    .flatMap(prime => ink.filter(second => second !== prime && second.substrate >= paperLimit).map(second => ({
      prime, second, ratio: contrast(prime.color, second.color), separation: delta(prime.color, second.color),
    })))
    .filter(pair => pair.ratio >= pairLimit)
    .sort((a, b) => a.prime.distance - b.prime.distance || b.ratio - a.ratio || b.separation - a.separation)
  const selected = ranked[0]
  const findings: Result['findings'] = ink.map(row => ({
    id: row.item.id, title: row.item.name,
    detail: `对底纸 ${row.substrate ? row.substrate.toFixed(2) + ':1' : '待测'} · L* ${row.color.l} · a* ${row.color.a} · b* ${row.color.b}`,
    value: selected?.prime === row ? '推荐主墨' : selected?.second === row ? '推荐副墨' : `ΔE ${row.distance.toFixed(1)}`,
    tone: selected?.prime === row || selected?.second === row ? 'good' : row.substrate < paperLimit ? 'warn' : 'neutral',
  }))
  return {
    headline: !paper ? '底纸留白尚无测样' : selected ? `${selected.prime.item.name} × ${selected.second.item.name}` : '无双墨组合符合条件',
    summary: `${parameters.stock || '所选底纸'} · 主墨至稿色 ≤ ${tolerance} ΔE，双色预估对比需达 ${pairLimit}:1。`,
    metrics: [
      { label: '可行搭配', value: `${ranked.length} 组`, detail: '同时满足色差与两种对比约束' },
      { label: '最近稿色', value: ink.length ? `${ink[0].distance.toFixed(1)} ΔE` : '—', detail: ink[0]?.item.name ?? '待加入同纸批墨样' },
      { label: '组合对比', value: selected ? `${selected.ratio.toFixed(2)}:1` : '—', detail: selected ? `双墨色距 ${selected.separation.toFixed(1)} ΔE` : '暂无通过筛选的组合' },
    ],
    findings,
    plot: { title: '墨样与设计稿的 CIE76 色差', unit: 'ΔE', variant: 'bars', marks: ink.map(row => ({ label: row.item.name, value: Number(row.distance.toFixed(2)), limit: tolerance, group: row.item.group })) },
  }
}
