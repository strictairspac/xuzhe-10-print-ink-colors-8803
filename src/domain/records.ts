import type { Field, Item } from '../core/types'

export const fields: Field[] = [
  { key: 'kind', label: '测样角色', type: 'select', options: ['底纸', '墨样'] },
  { key: 'stock', label: '底纸批次', type: 'select', options: ['A4-06 米卡纸', 'B2-81 雾灰纸'] },
  { key: 'l', label: '明度 L*', type: 'number', min: 0, max: 100, step: 0.1 },
  { key: 'a', label: '红绿 a*', type: 'number', min: -130, max: 130, step: 0.1 },
  { key: 'b', label: '黄蓝 b*', type: 'number', min: -130, max: 130, step: 0.1 },
]

export const seedRecords: Item[] = [
  { id: 'A4', name: '米卡纸留白', group: '未上墨', values: { kind: '底纸', stock: 'A4-06 米卡纸', l: 94, a: 1.5, b: 8 }, note: '干燥 24 小时后同灯复测。' },
  { id: 'I-11', name: '栗锈红 A4', group: '暖色专墨', values: { kind: '墨样', stock: 'A4-06 米卡纸', l: 43, a: 48, b: 34 }, note: '与秋季展售单的设计红最接近。' },
  { id: 'I-12', name: '朱陶红 A4', group: '暖色专墨', values: { kind: '墨样', stock: 'A4-06 米卡纸', l: 48, a: 44, b: 29 }, note: '来自新批罐样。' },
  { id: 'I-21', name: '夜雾蓝 A4', group: '副色候选', values: { kind: '墨样', stock: 'A4-06 米卡纸', l: 22, a: 1, b: -33 }, note: '蓝墨较深，适合测试双墨区分度。' },
  { id: 'I-23', name: '青石灰 A4', group: '副色候选', values: { kind: '墨样', stock: 'A4-06 米卡纸', l: 66, a: -5, b: -5 }, note: '半透墨在米卡纸有略微吸收。' },
  { id: 'I-26', name: '黑砂墨 A4', group: '深色专墨', values: { kind: '墨样', stock: 'A4-06 米卡纸', l: 15, a: 1, b: 2 }, note: '小字号文字的备用罐。' },
  { id: 'B2', name: '雾灰纸留白', group: '未上墨', values: { kind: '底纸', stock: 'B2-81 雾灰纸', l: 81, a: -1, b: 3 }, note: '雾灰纸留白实测。' },
  { id: 'I-31', name: '雾莓红 B2', group: '暖色专墨', values: { kind: '墨样', stock: 'B2-81 雾灰纸', l: 42, a: 39, b: 24 }, note: '雾灰纸的稳定红墨样。' },
  { id: 'I-32', name: '幽檀蓝 B2', group: '副色候选', values: { kind: '墨样', stock: 'B2-81 雾灰纸', l: 18, a: 4, b: -22 }, note: '同版次夜色备选。' },
]

/** 每支墨样对应一罐库存，键为墨样记录编号。 */
export const seedCans: Record<string, number> = {
  'I-11': 18,
  'I-12': 6,
  'I-21': 4,
  'I-23': 12,
  'I-26': 9,
  'I-31': 8,
  'I-32': 3,
}
