/** Gaussian math, DSPK SH extraction, and PLY round-trip regression tests. */
import assert from 'node:assert/strict';
import {
  covarianceDeterminant, covarianceOf, gaussianAmplitudeAt, gaussianIsosurfacePoint,
  gaussianPdfAt, isosurfaceAmplitude, mahalanobisSquared, principalAxes, quatToMat3,
  symmetricEigen, type Vec3,
} from '../src/engine/gaussian.ts';
import { buildCloud, decodeSplatCloud, encodeSplatCloud } from '../src/engine/dspk.ts';
import { parseGaussianPly } from '../src/engine/ply.ts';
import { SplatLayer } from '../src/engine/SplatLayer.ts';

const close = (actual: number, expected: number, epsilon = 1e-8) => {
  assert.ok(Number.isFinite(actual), `expected finite value, got ${actual}`);
  assert.ok(Math.abs(actual - expected) <= epsilon, `${actual} != ${expected} (±${epsilon})`);
};
const closeVec = (actual: Vec3, expected: Vec3, epsilon = 1e-8) => {
  for (let k = 0; k < 3; k++) close(actual[k], expected[k], epsilon);
};

// Identity and a known 90-degree Z rotation.
assert.deepEqual(quatToMat3([0, 0, 0, 1]), [1, 0, 0, 0, 1, 0, 0, 0, 1]);
const q90: [number, number, number, number] = [0, 0, -Math.SQRT1_2, Math.SQRT1_2];
const r90 = quatToMat3(q90);
close(r90[0], 0); close(r90[1], -1); close(r90[3], 1); close(r90[4], 0);
const scales: Vec3 = [2, 1, 0.5];
const covariance = covarianceOf(scales, q90);
close(covariance[0], 1); close(covariance[4], 4); close(covariance[8], 0.25);
close(covariance[1], 0); close(covariance[3], 0);

// Eigen-decomposition must reconstruct the same symmetric covariance.
const eigen = symmetricEigen(covariance);
closeVec(eigen.values, [4, 1, 0.25]);
const axes = principalAxes(scales, q90);
closeVec(axes.sigmas, [2, 1, 0.5]);
const reconstructed = new Array(9).fill(0);
for (let k = 0; k < 3; k++) for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) {
  reconstructed[i * 3 + j] += axes.directions[k][i] * axes.eigenvalues[k] * axes.directions[k][j];
}
for (let k = 0; k < 9; k++) close(reconstructed[k], covariance[k], 1e-7);

// Constant-Mahalanobis-radius surface and normalized PDF/amplitude semantics.
const center: Vec3 = [3, -2, 7];
const identityAxes = principalAxes([2, 1, 0.5], [0, 0, 0, 1]);
const shell = gaussianIsosurfacePoint([1, 0, 0], center, identityAxes, 2);
closeVec(shell, [7, -2, 7]);
close(mahalanobisSquared(shell, center, covarianceOf([2, 1, 0.5], [0, 0, 0, 1])), 4);
const identityCovariance = covarianceOf([2, 1, 0.5], [0, 0, 0, 1]);
close(covarianceDeterminant(identityCovariance), 1);
close(gaussianPdfAt(center, center, identityCovariance), 1 / (Math.pow(2 * Math.PI, 1.5) * Math.sqrt(1)));
close(gaussianAmplitudeAt(shell, center, identityCovariance, 0.8), isosurfaceAmplitude(0.8, 2));
console.log('PASS Gaussian math: quaternion, covariance, eigen axes, PDF, amplitude, isosurface');

// Real codec path: one anisotropic SH3 splat, inspected and exported back to PLY.
const sh1 = new Float64Array(9);
const sh3 = new Float64Array(36);
for (let k = 0; k < 9; k++) sh1[k] = (k - 4) / 31;
for (let k = 0; k < 36; k++) sh3[k] = (k - 18) / 47;
const cloud = buildCloud({
  centers: [1, 2, 3], quats: [0, 0, 0, 1], scales: [0.4, 0.2, 0.1],
  colors: [0.72, 0.61, 0.83], alphas: [0.77], toothIds: new Uint8Array([11]),
  layerIds: new Uint8Array([1]), flags: new Uint8Array([0]), sh1, sh3,
  meta: { name: 'gaussian-inspector-test', kind: 'ios', unit: 'mm' },
});
const decoded = decodeSplatCloud(encodeSplatCloud(cloud));
const layer = new SplatLayer(decoded);
const inspected = layer.inspect(0);
assert.ok(inspected);
assert.equal(inspected.shDegree, 3);
assert.equal(inspected.shDC.length, 3);
assert.equal(inspected.shDCStored, false);
assert.equal(inspected.sh1?.length, 9);
assert.equal(inspected.sh2?.length, 15);
assert.equal(inspected.sh3?.length, 21);
assert.equal(inspected.shRest?.length, 36);
close(inspected.sh2![0], (decoded.sh3![0] / 7) * decoded.sh3Scale, 1e-7);
close(inspected.sh3![0], (decoded.sh3![15] / 7) * decoded.sh3Scale, 1e-7);
assert.equal(inspected.rotation.length, 9);
assert.equal(inspected.covariance.length, 9);
assert.equal(inspected.axes.directions.length, 3);

layer.setSplatColor(0, [0.2, 0.3, 0.4]);
const edited = layer.inspect(0);
assert.ok(edited);
const exported = layer.exportPly();
const parsed = parseGaussianPly(exported, 'roundtrip.ply');
assert.equal(parsed.cloud.raw?.shDegree, 3);
assert.equal(parsed.cloud.raw?.shRestCount, 45);
assert.equal(parsed.cloud.raw?.shDC?.length, 3);
const roundtripLayer = new SplatLayer(parsed.cloud);
const roundtrip = roundtripLayer.inspect(0);
assert.ok(roundtrip);
assert.equal(roundtrip.shDCStored, true);
for (let k = 0; k < 3; k++) close(roundtrip.shDC![k], edited.shDC![k], 1e-6);
assert.equal(roundtrip.sh1?.length, 9);
assert.equal(roundtrip.sh2?.length, 15);
assert.equal(roundtrip.sh3?.length, 21);
for (let k = 0; k < 21; k++) close(roundtrip.sh3![k], inspected.sh3![k], 1e-6);
roundtripLayer.setSplatColor(0, [0.9, 0.1, 0.5]);
const editedRaw = roundtripLayer.inspect(0);
assert.ok(editedRaw);
for (let k = 0; k < 3; k++) close(editedRaw.shDC![k], ([0.9, 0.1, 0.5][k] - 0.5) / 0.28209479177387814, 1e-6);
roundtripLayer.dispose();
layer.dispose();
console.log('PASS DSPK SH3 inspector: 3 DC + 9 SH1 + 15 SH2 + 21 SH3 coefficients');
console.log('PASS PLY round-trip: SH3 payload retained, DC source restored');
console.log('3/3 Gaussian regression tests passed');
