export type LayerSpec = {
  id: number;
  key: string;
  en: string;
  color: string;
  alpha: number;
  note?: string;
};

export const LESION_LABEL: Record<string, { cn: string; en: string; code: string }> = {
  'occlusal-caries': { cn: 'Occlusal caries', en: 'Occlusal caries', code: 'ICDAS 3' },
  'white-spot': { cn: 'White spot lesion', en: 'White spot lesion', code: 'ICDAS 1–2' },
  calculus: { cn: 'Calculus deposit', en: 'Calculus deposit', code: 'CPITN 2' },
  impaction: { cn: 'Mesioangular impaction', en: 'Mesioangular impaction', code: 'Pell–Gregory B' },
};

export const LOCAL_LAYER_NAMES: Record<number, string> = {
  0: 'Gingiva / Background', 1: 'Teeth / Enamel', 2: 'Roots / Dentine', 3: 'Alveolar Bone',
  4: 'IAN Canal', 5: 'Other Tissue', 6: 'Pulp', 7: 'Maxillary Sinus', 8: 'Restoration',
};

export const IOS_LAYERS: LayerSpec[] = [
  { id: 0, key: 'gingiva', en: 'Gingiva', color: '#c66c70', alpha: 1 },
  { id: 1, key: 'enamel', en: 'Enamel', color: '#eee8d8', alpha: 1 },
  { id: 2, key: 'root', en: 'Dentine', color: '#e2d6be', alpha: 1 },
  { id: 8, key: 'restoration', en: 'Restoration', color: '#bac4ce', alpha: 1 },
];

export const CBCT_LAYERS: LayerSpec[] = [
  { id: 1, key: 'teeth', en: 'Teeth & Roots', color: '#eee8d8', alpha: 1 },
  { id: 3, key: 'alveolar', en: 'Alveolar Bone', color: '#cec4b0', alpha: 0.34, note: 'Translucent cortical bone shell' },
  { id: 4, key: 'nerve', en: 'IAN Canal', color: '#facc3c', alpha: 1 },
  { id: 7, key: 'sinus', en: 'Maxillary Sinus', color: '#78a0d2', alpha: 0.32 },
];

export function layerSpecsFor(ids: number[]): LayerSpec[] {
  const known = [...IOS_LAYERS, ...CBCT_LAYERS];
  return ids.map((id) => known.find((layer) => layer.id === id) ?? {
    id, key: `layer-${id}`, en: LOCAL_LAYER_NAMES[id] ?? `Layer ${id}`,
    color: '#94a3b8', alpha: 1,
  });
}
