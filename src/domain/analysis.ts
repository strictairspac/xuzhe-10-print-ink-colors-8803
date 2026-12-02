import type { Item, PairOption, Parameters, Result } from '../core/types'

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

export function pairNeeds(parameters: Parameters) {
  return {
    prime: Math.max(0, Number(parameters.primeNeed) || 0),
    second: Math.max(0, Number(parameters.secondNeed) || 0),
  }
}

/**
 * 只比较同一底纸上的有效墨样，返回颜色已达标的主副墨搭配。
 * 余量存在每个墨罐的可用量里；推荐时再按需用量筛选。
 */
export function rankPairs(items: Item[], parameters: Parameters, available: Record<string, number>, inputs?: string[]): PairOption[] {
  const scope = inputs?.length ? new Set(inputs) : undefined
  const inStock = items.filter(item => item.values.stock === parameters.stock)
    .filter(item => item.values.kind === '底纸' || !scope || scope.has(item.id))
  const paperSample = inStock.find(item => item.values.kind === '底纸')
  const paper = paperSample ? sample(paperSample.values) : null
  if (!paper) return []
  const target = sample(parameters)
  const tolerance = Math.max(0, Number(parameters.tolerance) || 0)
  const paperLimit = Math.max(1, Number(parameters.paper) || 1)
  const pairLimit = Math.max(1, Number(parameters.pair) || 1)
  const ink = inStock.filter(item => item.values.kind === '墨样').map(item => {
    const color = sample(item.values)
    return {
      item, color,
      distance: delta(color, target),
      substrate: paper ? contrast(color, paper) : 0,
      available: available[item.id] ?? 0,
    }
  })
  const onPaper = ink.filter(row => row.substrate >= paperLimit)
  const primes = onPaper.filter(row => row.distance <= tolerance)
  return primes
    .flatMap(prime => onPaper.filter(second => second.item.id !== prime.item.id).map(second => ({
      primeId: prime.item.id,
      primeName: prime.item.name,
      secondId: second.item.id,
      secondName: second.item.name,
      primeDistance: prime.distance,
      ratio: contrast(prime.color, second.color),
      separation: delta(prime.color, second.color),
      primeAvailable: prime.available,
      secondAvailable: second.available,
    })))
    .filter(pair => pair.ratio >= pairLimit)
    .sort((a, b) => a.primeDistance - b.primeDistance || b.ratio - a.ratio || b.separation - a.separation
      || a.primeId.localeCompare(b.primeId) || a.secondId.localeCompare(b.secondId))
}

export function canFit(pair: PairOption, needs: { prime: number; second: number }) {
  return pair.primeAvailable >= needs.prime && pair.secondAvailable >= needs.second
}

export function evaluate(items: Item[], parameters: Parameters, available: Record<string, number>, inputs?: string[]): Result {
  const scope = inputs?.length ? new Set(inputs) : undefined
  // 底纸是批次属性，始终参与比色；墨样只比较本次勾选的记录。
  const inStock = items.filter(item => item.values.stock === parameters.stock)
  const scopedInk = inStock.filter(item => item.values.kind === '底纸' || !scope || scope.has(item.id))
  const paperSample = inStock.find(item => item.values.kind === '底纸')
  const paper = paperSample ? sample(paperSample.values) : null
  const target = sample(parameters)
  const tolerance = Math.max(0, Number(parameters.tolerance) || 0)
  const paperLimit = Math.max(1, Number(parameters.paper) || 1)
  const pairLimit = Math.max(1, Number(parameters.pair) || 1)
  const needs = pairNeeds(parameters)
  const ink = scopedInk.filter(item => item.values.kind === '墨样').map(item => {
    const color = sample(item.values)
    return { item, color, distance: delta(color, target), substrate: paper ? contrast(color, paper) : 0, available: available[item.id] ?? 0 }
  }).sort((a, b) => a.distance - b.distance || a.item.id.localeCompare(b.item.id))
  const ranked = paper ? rankPairs(items, parameters, available, inputs) : []
  const fitted = ranked.filter(pair => canFit(pair, needs))
  const selected = fitted[0]
  const findings: Result['findings'] = ink.map(row => {
    const isPrime = selected?.primeId === row.item.id
    const isSecond = selected?.secondId === row.item.id
    const stockLabel = row.available < Math.min(needs.prime, needs.second) ? '余量不足'
      : row.available < Math.max(needs.prime, needs.second) ? '仅够一色' : '可作备用'
    const value = isPrime ? '推荐主墨' : isSecond ? '推荐副墨'
      : row.distance > tolerance ? `ΔE ${row.distance.toFixed(1)}`
      : row.substrate < paperLimit ? '底纸对比不足' : stockLabel
    return {
      id: row.item.id,
      title: row.item.name,
      detail: `对底纸 ${row.substrate ? row.substrate.toFixed(2) + ':1' : '待测'} · 罐余 ${row.available.toFixed(2)} 罐 · L* ${row.color.l} · a* ${row.color.a} · b* ${row.color.b}`,
      value,
      tone: isPrime || isSecond ? 'good' : value === '可作备用' ? 'neutral' : 'warn',
    }
  })
  return {
    headline: !paper ? '底纸留白尚无测样' : selected ? `${selected.primeName} × ${selected.secondName}` : '无双墨组合符合条件',
    summary: `${parameters.stock || '所选底纸'} · 主墨需 ${needs.prime} 罐、副墨需 ${needs.second} 罐；主墨至稿色 ≤ ${tolerance} ΔE，底纸对比 ≥ ${paperLimit}:1，双色对比 ≥ ${pairLimit}:1。`,
    metrics: [
      { label: '可行搭配', value: `${fitted.length} / ${ranked.length} 组`, detail: '颜色达线且两罐余量够的搭配' },
      { label: '最近稿色', value: ink.length ? `${ink[0].distance.toFixed(1)} ΔE` : '—', detail: ink[0]?.item.name ?? '待加入同纸批墨样' },
      { label: '组合对比', value: selected ? `${selected.ratio.toFixed(2)}:1` : '—', detail: selected ? `双墨色距 ${selected.separation.toFixed(1)} ΔE` : '暂无通过筛选的组合' },
    ],
    findings,
    plot: { title: '墨样与设计稿的 CIE76 色差', unit: 'ΔE', variant: 'bars', marks: ink.map(row => ({ label: row.item.name, value: Number(row.distance.toFixed(2)), limit: tolerance, group: row.item.group })) },
    options: fitted,
    pick: selected ? {
      prime: selected.primeId, second: selected.secondId,
      primeName: selected.primeName, secondName: selected.secondName,
      primeNeed: needs.prime, secondNeed: needs.second,
    } : undefined,
  }
}
