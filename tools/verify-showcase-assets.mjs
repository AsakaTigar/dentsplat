#!/usr/bin/env node
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const root = resolve('public/assets');
const specs = [
  { id: 'prostho601', full: 'scene_prostho601_sh3.dspk', pruned: 'scene_prostho601_sh3_pruned10.dspk', preview: 'previews/prostho601.jpg', degree: 3, count: 74000 },
  { id: 'maxilla', full: 'scene_maxilla_sh3.dspk', pruned: 'scene_maxilla_sh3_pruned10.dspk', preview: 'previews/maxilla.jpg', degree: 3, count: 74000 },
  { id: 'dentvoxel0095', full: 'sceneB_dentvoxel_full.dspk', pruned: 'sceneB_dentvoxel_pruned.dspk', preview: 'previews/dentvoxel0095.jpg', degree: 1, count: 111000 },
  { id: 'mandible125', full: 'sceneA_trained_full.dspk', preview: 'previews/mandible125.jpg', degree: 1, count: 28691 },
  { id: 'materials', full: 'scene_materials_sh3.dspk', pruned: 'scene_materials_sh3_pruned10.dspk', preview: 'previews/materials.jpg', degree: 3, count: 74000 },
  { id: 'lego', full: 'scene_lego_sh3.dspk', pruned: 'scene_lego_sh3_pruned10.dspk', preview: 'previews/lego.jpg', degree: 3, count: 74000 },
  { id: 'bonsai', full: 'scene_bonsai_sh3.dspk', pruned: 'scene_bonsai_sh3_pruned10.dspk', preview: 'previews/bonsai.jpg', degree: 3, count: 41946 },
  { id: 'ficus', full: 'scene_ficus_sh3.dspk', pruned: 'scene_ficus_sh3_pruned10.dspk', preview: 'previews/ficus.jpg', degree: 3, count: 74000 },
];
const hash = (buf) => createHash('sha256').update(buf).digest('hex');
const readDspk = (name) => {
  const path = resolve(root, name);
  if (!existsSync(path)) throw new Error(`Missing ${name}`);
  const buf = readFileSync(path);
  if (buf.readUInt32LE(0) !== 0x4b505344) throw new Error(`${name}: bad magic`);
  const flags = buf.readUInt8(5);
  const degree = buf.readUInt8(6);
  const stride = buf.readUInt8(7);
  const count = buf.readUInt32LE(8);
  const metaLen = buf.readUInt32LE(44);
  const meta = JSON.parse(buf.subarray(128, 128 + metaLen).toString('utf8'));
  const expected = 128 + metaLen + count * stride;
  if (buf.length !== expected) throw new Error(`${name}: size mismatch ${buf.length} != ${expected}`);
  return { bytes: buf.length, count, stride, flags, degree, unit: meta.unit, kind: meta.kind, name: meta.name, sha256: hash(buf) };
};
const compressionScenes = new Set(['prostho601', 'maxilla', 'materials', 'lego', 'bonsai', 'ficus']);
const metric = (packet) => packet ? {
  splats: packet.count,
  bytes: packet.bytes,
  sh_degree: packet.degree,
  sha256: packet.sha256,
} : undefined;
const models = specs.map((spec) => {
  const full = readDspk(spec.full);
  const sh1Name = compressionScenes.has(spec.id) ? spec.full.replace(/_sh3\.dspk$/, '_sh1.dspk') : null;
  const pruned3Name = compressionScenes.has(spec.id) ? spec.full.replace(/_sh3\.dspk$/, '_sh3_pruned3.dspk') : null;
  const pruned10Name = compressionScenes.has(spec.id) ? spec.full.replace(/_sh3\.dspk$/, '_sh3_pruned10.dspk') : spec.pruned;
  const sh1 = sh1Name ? readDspk(sh1Name) : null;
  const pruned3 = pruned3Name ? readDspk(pruned3Name) : null;
  const pruned10 = pruned10Name ? readDspk(pruned10Name) : null;
  if (!existsSync(resolve(root, spec.preview))) throw new Error(`Missing preview ${spec.preview}`);
  if (full.degree !== spec.degree || full.count !== spec.count) throw new Error(`${spec.id}: unexpected full header`);
  if (full.bytes > 3670016) throw new Error(`${spec.id}: full packet exceeds 3.5 MB`);
  if (sh1 && (sh1.degree !== 1 || sh1.count !== full.count)) throw new Error(`${spec.id}: unexpected SH1 header`);
  if (pruned3 && (pruned3.degree !== full.degree || pruned3.count >= full.count)) throw new Error(`${spec.id}: invalid 3x packet`);
  if (pruned10 && (pruned10.degree !== full.degree || pruned10.count >= full.count)) throw new Error(`${spec.id}: invalid 10x packet`);
  return {
    id: spec.id,
    full: spec.full,
    sh1: sh1Name,
    pruned3: pruned3Name,
    pruned: pruned10Name,
    preview: spec.preview,
    ...full,
    sh1Header: sh1,
    pruned3Header: pruned3,
    prunedHeader: pruned10,
  };
});
const publicManifest = {
  generated: 'verified from DSPK headers',
  models: models.map((model) => ({
    id: model.id,
    full: metric(model),
    sh1: metric(model.sh1Header),
    pruned3: metric(model.pruned3Header),
    pruned: metric(model.prunedHeader),
  })),
};
mkdirSync('tools/out/stage2', { recursive: true });
writeFileSync('tools/out/stage2/showcase-assets.json', JSON.stringify(models, null, 2));
writeFileSync(resolve(root, 'showcase.json'), `${JSON.stringify(publicManifest, null, 2)}\n`);
console.log(JSON.stringify(publicManifest, null, 2));
