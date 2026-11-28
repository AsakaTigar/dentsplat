import type { ViewPreset } from '../engine/Viewer.ts';

export const assetUrl = (path: string) => `${import.meta.env.BASE_URL}${path.replace(/^\.\//, '')}`;

export type ShowcaseCategory = 'dental' | 'general';
export type ShowcasePreset = Partial<ViewPreset> & Pick<ViewPreset, 'id' | 'label'>;

export type ShowcaseModel = {
  id: string;
  name: string;
  category: ShowcaseCategory;
  categoryLabel: 'Dental 3DGS' | 'General 3DGS Benchmarks';
  full: string;
  pruned?: string;
  preview: string;
  shDegree: 0 | 1 | 2 | 3;
  shLabel: string;
  source: string;
  license: string;
  sourceUrl?: string;
  description: string;
  preset?: ShowcasePreset;
  proxyUrl?: string;
  metaUrl?: string;
  equalByteSplit?: boolean;
};

export const SHOWCASE_MODELS: ShowcaseModel[] = [
  {
    id: 'prostho601', name: 'Prosthetic Scan Bodies & Preps', category: 'dental', categoryLabel: 'Dental 3DGS',
    full: './assets/scene_prostho601_sh3.dspk', pruned: './assets/scene_prostho601_sh3_pruned10.dspk',
    preview: './assets/previews/prostho601.jpg', shDegree: 3, shLabel: 'SH3',
    source: 'ProsthoObjects3D · case 601', license: 'CC BY 4.0', sourceUrl: 'https://zenodo.org/records/18488594',
    description: 'A prosthetic dentistry scan with ceramic restorations, scan bodies and prepared teeth. Higher-order spherical harmonics retain view-dependent material response.',
    preset: { id: 'iso', label: 'Isometric', theta: 24, phi: 16 },
  },
  {
    id: 'maxilla', name: 'Maxillary Arch & Palate', category: 'dental', categoryLabel: 'Dental 3DGS',
    full: './assets/scene_maxilla_sh3.dspk', pruned: './assets/scene_maxilla_sh3_pruned10.dspk',
    preview: './assets/previews/maxilla.jpg', shDegree: 3, shLabel: 'SH3',
    source: 'Poseidon3D', license: 'CC BY 4.0', sourceUrl: 'https://zenodo.org/records/15608906',
    description: 'A complete maxillary arch for inspecting dentition, palatal anatomy and specular response across viewpoints.',
    preset: { id: 'iso', label: 'Isometric', theta: 20, phi: -16 },
  },
  {
    id: 'dentvoxel0095', name: 'Translucent 3D Anatomy', category: 'dental', categoryLabel: 'Dental 3DGS',
    full: './assets/sceneB_dentvoxel_full.dspk', pruned: './assets/sceneB_dentvoxel_pruned.dspk',
    preview: './assets/previews/dentvoxel0095.jpg', shDegree: 1, shLabel: 'SH1',
    source: 'DentVoxel · case 0095', license: 'CC BY 4.0',
    sourceUrl: 'https://figshare.com/articles/dataset/DentVoxel_a_fully_annotated_dental_CBCT_dataset_with_38_instance_anatomical_structures/31239889',
    description: 'Annotated dental anatomy reconstructed as translucent, layer-coded surfel Gaussians. The 10× view retains the existing equal-byte uniform versus anatomy-aware ablation.',
    preset: { id: 'iso', label: 'Isometric', theta: 12, phi: 10, radius: 158, target: [0, 0, 2] },
    proxyUrl: './assets/proxy_B_dentvoxel.glb', metaUrl: './assets/meta_B_dentvoxel.json', equalByteSplit: true,
  },
  {
    id: 'mandible125', name: 'Mandible · Brush 3DGS', category: 'dental', categoryLabel: 'Dental 3DGS',
    full: './assets/sceneA_trained_full.dspk', preview: './assets/previews/mandible125.jpg',
    shDegree: 1, shLabel: 'SH1', source: 'Poseidon3D · case 000125', license: 'CC BY 4.0',
    sourceUrl: 'https://zenodo.org/records/15608906',
    description: 'Brush-trained anisotropic 3DGS reconstruction of the case-125 mandible (SH1, 0.168 mm mean error). Compare with gsplat 3DGS, 2DGS and Surface Sampling in 4-Way Compare.',
    preset: { id: 'iso', label: 'Isometric', theta: 22, phi: 14, radius: 122 },
    proxyUrl: './assets/proxy_A_poseidon.glb', metaUrl: './assets/meta_A_gsplat.json',
  },
  {
    id: 'materials', name: 'Specular Materials', category: 'general', categoryLabel: 'General 3DGS Benchmarks',
    full: './assets/scene_materials_sh3.dspk', pruned: './assets/scene_materials_sh3_pruned10.dspk',
    preview: './assets/previews/materials.jpg', shDegree: 3, shLabel: 'SH3',
    source: 'NeRF Synthetic · materials', license: 'CC0 1.0', sourceUrl: 'https://www.blendswap.com/blend/10120',
    description: 'A synthetic material study for evaluating view-dependent highlights and higher-order spherical harmonics.',
  },
  {
    id: 'lego', name: 'Lego Technic', category: 'general', categoryLabel: 'General 3DGS Benchmarks',
    full: './assets/scene_lego_sh3.dspk', pruned: './assets/scene_lego_sh3_pruned10.dspk',
    preview: './assets/previews/lego.jpg', shDegree: 3, shLabel: 'SH3',
    source: 'NeRF Synthetic · lego', license: 'CC BY-NC', sourceUrl: 'https://www.blendswap.com/blend/11490',
    description: 'A detailed synthetic object benchmark with hard surfaces, sharp silhouettes and strong specular variation. The source model is noncommercial Creative Commons.',
  },
  {
    id: 'bonsai', name: 'Bonsai', category: 'general', categoryLabel: 'General 3DGS Benchmarks',
    full: './assets/scene_bonsai_sh3.dspk', pruned: './assets/scene_bonsai_sh3_pruned10.dspk',
    preview: './assets/previews/bonsai.jpg', shDegree: 3, shLabel: 'SH3',
    source: 'Mip-NeRF 360 · bonsai', license: 'CC BY 4.0', sourceUrl: 'https://jonbarron.info/mipnerf360/',
    description: 'A bounded real-world scene with fine foliage and challenging depth variation, shown as a general 3DGS benchmark.',
    preset: { id: 'iso', label: 'Reference view', theta: -112.556, phi: 8.553, radius: 4.668, target: [0.5416365, 1.2888675, 1.4764643] },
  },
  {
    id: 'ficus', name: 'Ficus', category: 'general', categoryLabel: 'General 3DGS Benchmarks',
    full: './assets/scene_ficus_sh3.dspk', pruned: './assets/scene_ficus_sh3_pruned10.dspk',
    preview: './assets/previews/ficus.jpg', shDegree: 3, shLabel: 'SH3',
    source: 'NeRF Synthetic · ficus', license: 'CC0 1.0', sourceUrl: 'https://www.blendswap.com/blend/23125',
    description: 'A synthetic plant scene for inspecting thin geometry, translucent-looking leaves and high-frequency detail.',
  },
];

export type ShowcaseMetric = {
  splats?: number;
  fullBytes?: number;
  prunedBytes?: number;
  shDegree?: number;
};

type ManifestEntry = {
  id?: string;
  splats?: number;
  count?: number;
  bytes?: number;
  full_bytes?: number;
  pruned_bytes?: number;
  sh_degree?: number;
  full?: { splats?: number; count?: number; bytes?: number; sh_degree?: number };
  pruned?: { splats?: number; count?: number; bytes?: number; sh_degree?: number };
};

/** Accept the small manifest's common object/array shapes without guessing missing values. */
export function normalizeShowcaseManifest(value: unknown): Record<string, ShowcaseMetric> {
  const out: Record<string, ShowcaseMetric> = {};
  if (!value || typeof value !== 'object') return out;
  const root = value as { models?: unknown; scenes?: unknown };
  const source = root.models ?? root.scenes ?? value;
  const add = (id: string, entry: ManifestEntry) => {
    if (!id || !entry || typeof entry !== 'object') return;
    const splats = entry.full?.splats ?? entry.full?.count ?? entry.splats ?? entry.count;
    const fullBytes = entry.full?.bytes ?? entry.full_bytes ?? entry.bytes;
    const prunedBytes = entry.pruned?.bytes ?? entry.pruned_bytes;
    const shDegree = entry.full?.sh_degree ?? entry.sh_degree;
    out[id] = {
      ...(Number.isFinite(splats) ? { splats: Number(splats) } : {}),
      ...(Number.isFinite(fullBytes) ? { fullBytes: Number(fullBytes) } : {}),
      ...(Number.isFinite(prunedBytes) ? { prunedBytes: Number(prunedBytes) } : {}),
      ...(Number.isFinite(shDegree) ? { shDegree: Number(shDegree) } : {}),
    };
  };
  if (Array.isArray(source)) {
    for (const entry of source) if (entry && typeof entry === 'object') {
      const item = entry as ManifestEntry;
      if (item.id) add(item.id, item);
    }
  } else if (source && typeof source === 'object') {
    for (const [id, entry] of Object.entries(source)) add(id, entry as ManifestEntry);
  }
  return out;
}

export const FOUR_WAY_MODELS = [
  { id: 'gsplat', name: 'gsplat 3DGS', url: './assets/sceneA_gsplat_web.dspk', bytes: 1600829, shLabel: 'SH0', note: 'MCMC-trained 3DGS web export' },
  { id: '2dgs', name: '2DGS', url: './assets/sceneA_2dgs_web.dspk', bytes: 484775, shLabel: 'SH0', note: 'Surfel 2DGS web export' },
  { id: 'brush', name: 'Brush 3DGS', url: './assets/sceneA_trained_full.dspk', bytes: 832835, shLabel: 'SH1', note: 'Brush-trained anisotropic Gaussians' },
  { id: 'sampling', name: 'Surface Sampling', url: './assets/sceneA_poseidon_full.dspk', bytes: 1196970, shLabel: 'SH0', note: 'Untrained same-source surface baseline' },
] as const;
