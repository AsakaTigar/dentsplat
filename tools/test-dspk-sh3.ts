/** Focused DSPK SH3 transport test: codec round-trip, legacy SH1, and trained-PLY import. */
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import {
  buildCloud, bytesOf, decodeSplatCloud, encodeSplatCloud, strideOf,
  DSPK_FLAG_HAS_SH1, DSPK_FLAG_HAS_SH3, DSPK_HEADER_BYTES, DSPK_MAGIC,
} from '../src/engine/dspk.ts';

const N = 3;
const centers = [0, 0, 0, 1, 2, 3, -2, 1, 4];
const quats = [0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1];
const scales = [0.2, 0.1, 0.05, 0.3, 0.15, 0.08, 0.25, 0.12, 0.06];
const colors = [0.8, 0.7, 0.6, 0.7, 0.8, 0.9, 0.6, 0.5, 0.4];
const alphas = [0.9, 0.8, 0.7];
const toothIds = new Uint8Array([11, 12, 0]);
const layerIds = new Uint8Array([1, 1, 0]);
const flags = new Uint8Array([1, 1, 0]);
const sh1 = new Float64Array(N * 9);
const sh3 = new Float64Array(N * 36);
for (let i = 0; i < N; i++) {
  for (let k = 0; k < 9; k++) sh1[i * 9 + k] = ((i * 9 + k) % 15 - 7) / 32;
  for (let k = 0; k < 36; k++) sh3[i * 36 + k] = (((i * 36 + k) * 13) % 37 - 18) / 41;
}
sh3[0] = 0.91;
sh3[1] = -0.91;
sh3[2] = 0.123456;
const input = { centers, quats, scales, colors, alphas, toothIds, layerIds, flags };
const meta = { name: 'sh3-roundtrip', kind: 'ios' as const, unit: 'mm' };
const clamp7 = (v: number) => {
  const q = Math.max(-7, Math.min(7, Math.round(v)));
  return q === 0 ? 0 : q;
};

// ---- SH1+SH3 codec round-trip
const cloud = buildCloud({ ...input, sh1, sh3, meta });
assert.equal(cloud.hasSH1, true);
assert.equal(cloud.hasSH3, true);
assert.equal(cloud.sh3!.length, N * 36);
assert.equal(cloud.sh3Scale, Math.fround(0.91));
assert.equal(cloud.sh3![0], 7);
assert.equal(cloud.sh3![1], -7);
assert.equal(strideOf(cloud), 47);
const metaBytes = new TextEncoder().encode(JSON.stringify(meta));
assert.equal(bytesOf(cloud), DSPK_HEADER_BYTES + metaBytes.length + N * 47);

const encoded = encodeSplatCloud(cloud);
const header = new DataView(encoded);
assert.equal(header.getUint32(0, true), DSPK_MAGIC);
assert.equal(header.getUint8(4), 1);
assert.equal(header.getUint8(5), DSPK_FLAG_HAS_SH1 | DSPK_FLAG_HAS_SH3);
assert.equal(header.getUint8(6), 3);
assert.equal(header.getUint8(7), 47);
assert.equal(header.getFloat32(116, true), cloud.sh3Scale);
assert.equal(header.getUint8(120), 4);
assert.equal(encoded.byteLength, bytesOf(cloud));

const payload = new Uint8Array(encoded);
const recordBase = DSPK_HEADER_BYTES + metaBytes.length;
for (let i = 0; i < N; i++) {
  for (let k = 0; k < 36; k += 2) {
    const lo = cloud.sh3![i * 36 + k] & 0xf;
    const hi = cloud.sh3![i * 36 + k + 1] & 0xf;
    assert.equal(payload[recordBase + i * 47 + 29 + (k >> 1)], lo | (hi << 4));
  }
}
assert.equal(payload[recordBase + 29], 0x97); // +7 in the low nibble, -7 in the high nibble

const decoded = decodeSplatCloud(encoded);
assert.equal(decoded.hasSH3, true);
assert.equal(decoded.sh3Scale, cloud.sh3Scale);
assert.equal(strideOf(decoded), 47);
assert.equal(bytesOf(decoded), encoded.byteLength);
let worstSh1Error = 0, worstSh3Error = 0;
for (let i = 0; i < N; i++) {
  for (let k = 0; k < 9; k++) {
    const at = i * 9 + k;
    const want = Math.max(-127, Math.min(127, Math.round(sh1[at] * 64)));
    assert.equal(decoded.sh1![at], want);
    worstSh1Error = Math.max(worstSh1Error, Math.abs(decoded.sh1![at] / 64 - sh1[at]));
  }
  for (let k = 0; k < 36; k++) {
    const at = i * 36 + k;
    const want = clamp7((sh3[at] / cloud.sh3Scale) * 7);
    assert.equal(decoded.sh3![at], want);
    worstSh3Error = Math.max(worstSh3Error,
      Math.abs((decoded.sh3![at] / 7) * decoded.sh3Scale - sh3[at]));
  }
}
assert.ok(worstSh1Error <= 1 / 128 + 1e-9);
assert.ok(worstSh3Error <= cloud.sh3Scale / 14 + 1e-6,
  `SH3 error ${worstSh3Error} exceeds half-step ${cloud.sh3Scale / 14}`);

console.log(`PASS DSPK SH1+SH3 round-trip: ${N} splats, stride 47 B, ${encoded.byteLength} B, ` +
  `sh3Scale ${cloud.sh3Scale.toFixed(6)}, max errors SH1=${worstSh1Error.toExponential(2)} ` +
  `SH3=${worstSh3Error.toExponential(2)}`);

// ---- legacy v1 SH1 packet (29-byte records, no SH3 header fields)
const legacyCloud = buildCloud({ ...input, sh1, meta: { name: 'legacy-sh1' } });
const legacyEncoded = encodeSplatCloud(legacyCloud);
const legacyHeader = new DataView(legacyEncoded);
assert.equal(legacyHeader.getUint8(4), 1);
assert.equal(legacyHeader.getUint8(5), DSPK_FLAG_HAS_SH1);
assert.equal(legacyHeader.getUint8(6), 1);
assert.equal(legacyHeader.getUint8(7), 29);
for (let i = 116; i <= 120; i++) assert.equal(new Uint8Array(legacyEncoded)[i], 0);
const legacy = decodeSplatCloud(legacyEncoded);
assert.equal(legacy.hasSH1, true);
assert.equal(legacy.hasSH3, false);
assert.equal(legacy.sh3, null);
assert.equal(legacy.sh3Scale, 1);
assert.equal(strideOf(legacy), 29);
assert.deepEqual(legacy.sh1, legacyCloud.sh1);
console.log(`PASS legacy DSPK SH1 decode: stride 29 B, ${legacy.count} splats, SH3 absent`);

// ---- trained PLY with f_rest_0..44 -> SH3 packet and conversion report
const dir = mkdtempSync(join(tmpdir(), 'dspk-sh3-test-'));
const props = ['x', 'y', 'z', 'f_dc_0', 'f_dc_1', 'f_dc_2'];
for (let k = 0; k < 45; k++) props.push('f_rest_' + k);
props.push('opacity', 'scale_0', 'scale_1', 'scale_2', 'rot_0', 'rot_1', 'rot_2', 'rot_3');
const plyStride = props.length * 4;
const plyHead = ['ply', 'format binary_little_endian 1.0', `element vertex ${N}`,
  ...props.map((p) => `property float ${p}`), 'end_header', ''].join('\n');
const ply = Buffer.alloc(plyHead.length + N * plyStride);
ply.write(plyHead, 'latin1');
let at = plyHead.length;
const put = (v: number) => { ply.writeFloatLE(v, at); at += 4; };
for (let i = 0; i < N; i++) {
  for (let k = 0; k < 3; k++) put(centers[i * 3 + k]);
  for (let k = 0; k < 3; k++) put(0);
  for (let k = 0; k < 9; k++) put(sh1[i * 9 + k]);
  for (let k = 0; k < 36; k++) put(sh3[i * 36 + k]);
  put(0);
  for (let k = 0; k < 3; k++) put(Math.log(scales[i * 3 + k]));
  put(1); put(0); put(0); put(0);
}
const plyPath = join(dir, 'sh3.ply'), outPath = join(dir, 'sh3.dspk'), metaPath = join(dir, 'meta.json');
writeFileSync(plyPath, ply);
const fdiPath = join(dir, 'fdi.bin'), layerPath = join(dir, 'layer.bin');
writeFileSync(fdiPath, toothIds);
writeFileSync(layerPath, layerIds);
const root = resolve(import.meta.dirname, '..');
const stdout = execFileSync(process.execPath,
  [join(import.meta.dirname, 'ply2dspk.ts'), '--in', plyPath, '--fdi', fdiPath, '--layer', layerPath,
    '--out', outPath, '--meta-out', metaPath],
  { cwd: root, encoding: 'utf8' });
const report = JSON.parse(stdout);
const importedBytes = readFileSync(outPath);
const imported = decodeSplatCloud(importedBytes.buffer.slice(
  importedBytes.byteOffset, importedBytes.byteOffset + importedBytes.byteLength));
assert.equal(report.sh_degree, 3);
assert.equal(report.record_stride_bytes, 47);
assert.equal(report.sh_quantization.sh3.bits, 4);
assert.deepEqual(report.sh_quantization.sh3.normalized_range, [-7, 7]);
assert.equal(report.sh_quantization.sh3.scale, imported.sh3Scale);
assert.equal(imported.hasSH3, true);
assert.equal(strideOf(imported), 47);
for (let k = 0; k < 36; k++) {
  assert.equal(imported.sh3![k], clamp7((sh3[k] / imported.sh3Scale) * 7));
}
console.log(`PASS ply2dspk SH3 import: sh_degree 3, stride 47 B, 36 coefficients/splat, ` +
  `scale ${imported.sh3Scale.toFixed(6)}`);
console.log('3/3 DSPK SH3 tests passed');
