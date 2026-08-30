// 矢印につけられる問いラベル。id は保存データに入るので変更しない。
export const LABELS = [
  { id: 'naze', text: 'なぜ？', color: '#d65a5a' },
  { id: 'douyatte', text: 'どうやって？', color: '#3d7ecc' },
  { id: 'sorede', text: 'それで？', color: '#3a9e6c' },
  { id: 'tatoeba', text: 'たとえば？', color: '#c78a2d' },
  { id: 'tsumari', text: 'つまり？', color: '#8a5dd0' },
  { id: 'hokaniwa', text: 'ほかには？', color: '#cf5f9d' },
];

export const DEFAULT_LABEL = 'naze';

export function labelById(id) {
  return LABELS.find((l) => l.id === id) ?? null;
}
