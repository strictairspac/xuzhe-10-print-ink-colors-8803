import type { Field, Scenario } from '../core/types'

export const controls: Field[] = [
  { key: 'stock', label: '打样底纸', type: 'select', options: ['A4-06 米卡纸', 'B2-81 雾灰纸'] },
  { key: 'l', label: '目标 L*', type: 'number', min: 0, max: 100, step: 0.1 },
  { key: 'a', label: '目标 a*', type: 'number', min: -130, max: 130, step: 0.1 },
  { key: 'b', label: '目标 b*', type: 'number', min: -130, max: 130, step: 0.1 },
  { key: 'tolerance', label: '主墨色差上限', type: 'number', unit: 'ΔE', min: 0, max: 200, step: 0.1 },
  { key: 'paper', label: '底纸最低对比', type: 'number', min: 1, max: 21, step: 0.1 },
  { key: 'pair', label: '双色最低对比', type: 'number', min: 1, max: 21, step: 0.1 },
  { key: 'primeNeed', label: '主墨需用', type: 'number', unit: '罐', min: 0, max: 200, step: 0.1 },
  { key: 'secondNeed', label: '副墨需用', type: 'number', unit: '罐', min: 0, max: 200, step: 0.1 },
]

export const scenarios: Scenario[] = [
  { name: '暖调书店海报', description: '用米卡纸试印栗红标题和一支对比副墨。', values: { stock: 'A4-06 米卡纸', l: 44, a: 47, b: 32, tolerance: 9, paper: 3, pair: 2, primeNeed: 2, secondNeed: 1 } },
  { name: '高对比标题', description: '把墨色互相辨识阈值提高到 4:1。', values: { stock: 'A4-06 米卡纸', l: 44, a: 47, b: 32, tolerance: 9, paper: 3, pair: 4, primeNeed: 2, secondNeed: 1 } },
  { name: '换雾灰纸打样', description: '用雾灰纸的实测同类墨样复算。', values: { stock: 'B2-81 雾灰纸', l: 44, a: 37, b: 28, tolerance: 8, paper: 2.4, pair: 2, primeNeed: 2, secondNeed: 1 } },
]
