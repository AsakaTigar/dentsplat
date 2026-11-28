import { useEffect, useRef, useState } from 'react';
import {
  gaussianIsosurfacePoint, gaussianPdfAt, isosurfaceAmplitude,
  type GaussianAxes, type GaussianInspect, type Vec3,
} from '../engine/gaussian.ts';
import type { DentSplatViewer } from '../engine/Viewer.ts';

const COLORS = ['#ef4444', '#22c55e', '#38bdf8'];

export function ShAppearancePlot({ sh1, base }: { sh1: number[]; base: Vec3 }) {
  const ref = useRef<HTMLCanvasElement | null>(null);
  useEffect(() => {
    const c = ref.current;
    if (!c) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const w = 268, h = 86;
    c.width = w * dpr; c.height = h * dpr;
    c.style.width = `${w}px`; c.style.height = `${h}px`;
    const ctx = c.getContext('2d')!;
    ctx.scale(dpr, dpr);
    ctx.clearRect(0, 0, w, h);
    const padL = 8, padR = 8, padT = 8, padB = 16;
    const plotW = w - padL - padR, plotH = h - padT - padB;
    const SH_C1 = 0.4886025119683723;
    const sample = (deg: number) => {
      const th = deg * Math.PI / 180;
      const v = [Math.sin(th), 0, Math.cos(th)];            // camera -> object reverse direction
      const dir = [v[1], -v[2], v[0]];                      // (-d.y, d.z, -d.x) in the shader
      const out = [0, 0, 0];
      for (let cch = 0; cch < 3; cch++) {
        const k = cch * 3;
        out[cch] = SH_C1 * (dir[0] * sh1[k] + dir[1] * sh1[k + 1] + dir[2] * sh1[k + 2]);
      }
      return out;
    };
    let max = 1e-6;
    for (let deg = 0; deg <= 360; deg += 4) for (const v of sample(deg)) max = Math.max(max, Math.abs(v));
    const y0 = padT + plotH / 2;
    ctx.strokeStyle = 'rgba(148,163,184,0.3)';
    ctx.beginPath(); ctx.moveTo(padL, y0); ctx.lineTo(w - padR, y0); ctx.stroke();
    for (let cch = 0; cch < 3; cch++) {
      ctx.strokeStyle = COLORS[cch];
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      for (let px = 0; px <= plotW; px += 1) {
        const deg = px / plotW * 360;
        const v = sample(deg)[cch];
        const py = y0 - (v / max) * (plotH / 2 - 2);
        if (px === 0) ctx.moveTo(padL + px, py); else ctx.lineTo(padL + px, py);
      }
      ctx.stroke();
    }
    ctx.fillStyle = 'rgba(148,163,184,0.8)';
    ctx.font = '9px ui-monospace, Menlo, monospace';
    ctx.fillText(`l=1 ΔRGB · azimuth 0–360° · |Δ|max ${max.toFixed(3)} · base ${base.map((x) => x.toFixed(2)).join('/')}`, padL, h - 3);
  }, [sh1, base]);
  return <canvas ref={ref} className="gauss-plot" aria-label="SH1 appearance across view directions" />;
}

export function ProjectionPlot({ viewer, index }: { viewer: DentSplatViewer | null; index: number }) {
  const ref = useRef<HTMLCanvasElement | null>(null);
  useEffect(() => {
    const c = ref.current;
    if (!c || !viewer) return;
    let raf = 0;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const w = 268, h = 112;
    c.width = w * dpr; c.height = h * dpr;
    c.style.width = `${w}px`; c.style.height = `${h}px`;
    const ctx = c.getContext('2d')!;
    const draw = () => {
      raf = requestAnimationFrame(draw);
      const p = viewer.projectedGaussian(index);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, w, h);
      ctx.strokeStyle = 'rgba(148,163,184,0.35)';
      ctx.strokeRect(0.5, 0.5, w - 1, h - 1);
      if (!p) {
        ctx.fillStyle = 'rgba(148,163,184,0.75)';
        ctx.font = '10px ui-monospace, Menlo, monospace';
        ctx.fillText('Gaussian behind camera / no projection', 9, h / 2);
        return;
      }
      const s = Math.min((w - 18) / p.viewportPx[0], (h - 18) / p.viewportPx[1]);
      const cx = 9 + p.centerPx[0] * s, cy = 9 + p.centerPx[1] * s;
      const ax = Math.max(1.2, p.sigmaPx[0] * s), ay = Math.max(1.2, p.sigmaPx[1] * s);
      if (cx >= 0 && cx <= w && cy >= 0 && cy <= h) {
        ctx.save();
        ctx.translate(cx, cy);
        ctx.rotate(p.angleRad);
        ctx.strokeStyle = '#38bdf8';
        ctx.lineWidth = 1.5;
        ctx.beginPath(); ctx.ellipse(0, 0, ax, ay, 0, 0, Math.PI * 2); ctx.stroke();
        ctx.restore();
        ctx.fillStyle = '#f59e0b';
        ctx.beginPath(); ctx.arc(cx, cy, 2, 0, Math.PI * 2); ctx.fill();
      }
      ctx.fillStyle = 'rgba(148,163,184,0.85)';
      ctx.font = '9px ui-monospace, Menlo, monospace';
      ctx.fillText(`screen 1σ ≈ ${p.sigmaPx[0].toFixed(1)} × ${p.sigmaPx[1].toFixed(1)} px · z ${p.depthMm.toFixed(1)} mm`, 8, h - 6);
    };
    draw();
    return () => cancelAnimationFrame(raf);
  }, [viewer, index]);
  return <canvas ref={ref} className="gauss-plot" aria-label="Live projected Gaussian ellipse" />;
}

export function GaussianDensityPlot({ center, covariance, axes, alpha, unit = 'mm' }: {
  center: Vec3; covariance: number[]; axes: GaussianAxes; alpha: number; unit?: string;
}) {
  const ref = useRef<HTMLCanvasElement | null>(null);
  useEffect(() => {
    const c = ref.current;
    if (!c) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const w = 268, h = 124;
    c.width = w * dpr; c.height = h * dpr;
    c.style.width = `${w}px`; c.style.height = `${h}px`;
    const ctx = c.getContext('2d')!;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);
    const padL = 8, padR = 8, padT = 8, padB = 18;
    const pw = w - padL - padR, ph = h - padT - padB;
    const maxSigma = Math.max(...axes.sigmas, 1e-5);
    const extent = maxSigma * 3.2;
    const peak = gaussianPdfAt(center, center, covariance);
    const img = ctx.createImageData(Math.round(pw * dpr), Math.round(ph * dpr));
    const iw = img.width, ih = img.height;
    for (let py = 0; py < ih; py++) {
      const v = (1 - 2 * py / (ih - 1)) * extent;
      for (let px = 0; px < iw; px++) {
        const u = (2 * px / (iw - 1) - 1) * extent;
        const m2 = (u / Math.max(1e-6, axes.sigmas[0])) ** 2 + (v / Math.max(1e-6, axes.sigmas[1])) ** 2;
        const f = Math.exp(-0.5 * m2);
        const o = (py * iw + px) * 4;
        img.data[o] = Math.round(8 + 34 * f);
        img.data[o + 1] = Math.round(20 + 190 * f);
        img.data[o + 2] = Math.round(35 + 210 * f);
        img.data[o + 3] = 255;
      }
    }
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.putImageData(img, Math.round(padL * dpr), Math.round(padT * dpr));
    ctx.restore();
    ctx.strokeStyle = 'rgba(255,255,255,0.28)';
    ctx.lineWidth = 1;
    for (const rho of [1, 2, 3]) {
      ctx.beginPath();
      ctx.ellipse(
        padL + pw / 2, padT + ph / 2,
        (axes.sigmas[0] * rho / extent) * pw / 2,
        (axes.sigmas[1] * rho / extent) * ph / 2,
        0, 0, Math.PI * 2,
      );
      ctx.stroke();
      ctx.fillStyle = 'rgba(255,255,255,0.82)';
      ctx.font = '8px ui-monospace, Menlo, monospace';
      ctx.fillText(`${rho}σ`, padL + pw / 2 + (axes.sigmas[0] * rho / extent) * pw / 2 + 2, padT + ph / 2 - 2);
    }
    ctx.fillStyle = 'rgba(226,232,240,0.9)';
    ctx.font = '9px ui-monospace, Menlo, monospace';
    ctx.fillText(`N(μ,Σ) peak ${peak.toExponential(2)} ${unit}⁻³ · α·G(0)=${alpha.toFixed(3)}`, padL, h - 5);
    ctx.fillStyle = 'rgba(148,163,184,0.85)';
    ctx.fillText(`1σ shell α=${isosurfaceAmplitude(alpha, 1).toFixed(3)} · 2σ=${isosurfaceAmplitude(alpha, 2).toFixed(3)} · 3σ=${isosurfaceAmplitude(alpha, 3).toFixed(3)}`, padL, h - 16);
  }, [center, covariance, axes, alpha, unit]);
  return <canvas ref={ref} className="gauss-plot" aria-label="3D Gaussian probability density slice and isosurfaces" />;
}

export function MatrixGrid({ values, label }: { values: number[]; label: string }) {
  return <div className="cov-grid" role="table" aria-label={label}>
    {[0, 1, 2].map((row) => [0, 1, 2].map((column) =>
      <span key={`${row}-${column}`} role="cell" className={row === column ? 'diag' : ''}>{values[row * 3 + column].toFixed(4)}</span>))}
  </div>;
}

export function ShCoefficientPanel({ gaussian }: { gaussian: GaussianInspect }) {
  const bands = [
    { degree: 0, perChannel: 1, values: gaussian.shDC, range: 'f_dc_0..2' },
    { degree: 1, perChannel: 3, values: gaussian.sh1, range: 'f_rest_0..8' },
    { degree: 2, perChannel: 5, values: gaussian.sh2, range: 'f_rest_9..23' },
    { degree: 3, perChannel: 7, values: gaussian.sh3, range: 'f_rest_24..44' },
  ];
  const count = bands.reduce((sum, band) => sum + (band.values?.length ?? 0), 0);
  const fmt = (value: number) => Math.abs(value) < 0.0005 ? '0.0000' : value.toFixed(4);
  return <details className="panel-details sh-panel" open>
    <summary>Spherical harmonics · {count} coefficients · SH{gaussian.shDegree}</summary>
    <p className="panel-note">
      {gaussian.precision === 'fp32'
        ? 'FP32 source coefficients in channel-major R/G/B order.'
        : 'DSPK-decoded coefficients: SH1 uses int8/64; SH2/3 use signed 4-bit values with the packet scale.'}
      {gaussian.shDC && !gaussian.shDCStored ? ' DC is reconstructed from quantized display RGB, not an original f_dc payload.' : ''}
    </p>
    {bands.map((band) => <div className="sh-band" key={band.degree}>
      <div className="sh-band-heading"><b>l={band.degree}</b><span>{band.range}</span><em>{band.values?.length ?? 0} coeff</em></div>
      {band.values ? <div className="sh-channels">
        {['R', 'G', 'B'].map((channel, channelIndex) => {
          const start = channelIndex * band.perChannel;
          return <div key={channel}><b>{channel}</b><code>{band.values!.slice(start, start + band.perChannel).map(fmt).join(' ')}</code></div>;
        })}
      </div> : <p className="panel-note">Not present in this packet.</p>}
    </div>)}
  </details>;
}

const ISO_RINGS = 12;
const ISO_SEGMENTS = 24;
const ISO_VERTICES: Vec3[] = [];
const ISO_FACES: [number, number, number][] = [];
for (let ring = 0; ring <= ISO_RINGS; ring++) {
  const phi = ring / ISO_RINGS * Math.PI;
  for (let segment = 0; segment <= ISO_SEGMENTS; segment++) {
    const theta = segment / ISO_SEGMENTS * Math.PI * 2;
    ISO_VERTICES.push([Math.sin(phi) * Math.cos(theta), Math.cos(phi), Math.sin(phi) * Math.sin(theta)]);
  }
}
for (let ring = 0; ring < ISO_RINGS; ring++) {
  for (let segment = 0; segment < ISO_SEGMENTS; segment++) {
    const a = ring * (ISO_SEGMENTS + 1) + segment;
    const b = a + ISO_SEGMENTS + 1;
    ISO_FACES.push([a, b, a + 1], [a + 1, b, b + 1]);
  }
}

/** Software-rendered, rotatable 3D constant-Mahalanobis-radius surface. */
export function GaussianIsosurfacePlot({ axes, alpha, sigmaRadius, unit = 'mm' }: {
  axes: GaussianAxes; alpha: number; sigmaRadius: number; unit?: string;
}) {
  const ref = useRef<HTMLCanvasElement | null>(null);
  const drag = useRef<{ x: number; y: number } | null>(null);
  const [view, setView] = useState({ yaw: -0.62, pitch: 0.42, zoom: 1 });
  useEffect(() => {
    const c = ref.current;
    if (!c) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const w = 268, h = 188;
    c.width = w * dpr; c.height = h * dpr;
    c.style.width = `${w}px`; c.style.height = `${h}px`;
    const ctx = c.getContext('2d')!;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const bg = ctx.createLinearGradient(0, 0, 0, h);
    bg.addColorStop(0, '#101923'); bg.addColorStop(1, '#080d13');
    ctx.fillStyle = bg; ctx.fillRect(0, 0, w, h);

    const cy = Math.cos(view.yaw), sy = Math.sin(view.yaw);
    const cp = Math.cos(view.pitch), sp = Math.sin(view.pitch);
    const rotate = ([x, y, z]: Vec3): Vec3 => {
      const x1 = x * cy + z * sy, z1 = -x * sy + z * cy;
      return [x1, y * cp - z1 * sp, y * sp + z1 * cp];
    };
    const points = ISO_VERTICES.map((direction) => rotate(gaussianIsosurfacePoint(direction, [0, 0, 0], axes, sigmaRadius)));
    const radius = Math.max(1e-6, sigmaRadius * Math.hypot(...axes.sigmas));
    const scale = Math.min(w, h) * 0.37 / radius * view.zoom;
    const project = ([x, y, z]: Vec3): [number, number, number] => [w / 2 + x * scale, h / 2 - 4 - y * scale, z];
    const screen = points.map(project);
    const faces = ISO_FACES.map(([a, b, cidx]) => {
      const A = points[a], B = points[b], C = points[cidx];
      const ux = B[0] - A[0], uy = B[1] - A[1], uz = B[2] - A[2];
      const vx = C[0] - A[0], vy = C[1] - A[1], vz = C[2] - A[2];
      const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
      const nl = Math.hypot(nx, ny, nz) || 1;
      const light = Math.abs((nx * -0.35 + ny * 0.55 + nz * 0.76) / nl);
      return { ids: [a, b, cidx] as const, depth: (A[2] + B[2] + C[2]) / 3, light };
    }).sort((a, b) => b.depth - a.depth);
    for (const face of faces) {
      const [a, b, cidx] = face.ids.map((id) => screen[id]);
      const shade = 0.28 + face.light * 0.72;
      ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); ctx.lineTo(cidx[0], cidx[1]); ctx.closePath();
      ctx.fillStyle = `rgba(${Math.round(30 + 34 * shade)},${Math.round(117 + 92 * shade)},${Math.round(170 + 70 * shade)},${0.18 + 0.28 * shade})`;
      ctx.fill();
      ctx.strokeStyle = `rgba(125,211,252,${0.05 + 0.12 * shade})`; ctx.lineWidth = 0.45; ctx.stroke();
    }

    const colors = ['#ef4444', '#22c55e', '#3b82f6'];
    for (let k = 0; k < 3; k++) {
      const endpoint = rotate(axes.directions[k].map((v) => v * axes.sigmas[k] * sigmaRadius * 1.22) as Vec3);
      const p = project(endpoint);
      ctx.beginPath(); ctx.moveTo(w / 2, h / 2 - 4); ctx.lineTo(p[0], p[1]);
      ctx.strokeStyle = colors[k]; ctx.lineWidth = 1.1; ctx.stroke();
      ctx.fillStyle = colors[k]; ctx.font = '8px ui-monospace, Menlo, monospace'; ctx.fillText(`σ${k + 1}`, p[0] + 3, p[1] - 2);
    }
    ctx.fillStyle = '#f59e0b'; ctx.beginPath(); ctx.arc(w / 2, h / 2 - 4, 2.2, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = 'rgba(226,232,240,0.9)'; ctx.font = '9px ui-monospace, Menlo, monospace';
    ctx.fillText(`ρ=${sigmaRadius}σ · dᵀΣ⁻¹d=${sigmaRadius * sigmaRadius} · αG=${isosurfaceAmplitude(alpha, sigmaRadius).toFixed(4)}`, 8, h - 18);
    const peakPdf = gaussianPdfAt([0, 0, 0], [0, 0, 0], covarianceFromAxes(axes));
    const contourPdf = peakPdf * Math.exp(-0.5 * sigmaRadius * sigmaRadius);
    ctx.fillStyle = 'rgba(148,163,184,0.82)';
    ctx.fillText(`PDF contour ${contourPdf.toExponential(2)} ${unit}⁻³ · drag / wheel`, 8, h - 5);
  }, [axes, alpha, sigmaRadius, unit, view]);
  return <div className="gaussian-iso">
    <canvas
      ref={ref}
      className="gauss-plot"
      aria-label="Rotatable 3D Gaussian probability-density isosurface"
      onPointerDown={(event) => { drag.current = { x: event.clientX, y: event.clientY }; event.currentTarget.setPointerCapture(event.pointerId); }}
      onPointerMove={(event) => {
        if (!drag.current) return;
        const dx = event.clientX - drag.current.x, dy = event.clientY - drag.current.y;
        drag.current = { x: event.clientX, y: event.clientY };
        setView((current) => ({ ...current, yaw: current.yaw + dx * 0.012, pitch: Math.max(-1.45, Math.min(1.45, current.pitch + dy * 0.012)) }));
      }}
      onPointerUp={() => { drag.current = null; }}
      onPointerCancel={() => { drag.current = null; }}
      onWheel={(event) => { event.preventDefault(); setView((current) => ({ ...current, zoom: Math.max(0.55, Math.min(2.4, current.zoom * (event.deltaY > 0 ? 0.92 : 1.08))) })); }}
    />
    <button type="button" className="iso-reset" onClick={() => setView({ yaw: -0.62, pitch: 0.42, zoom: 1 })}>Reset 3D view</button>
  </div>;
}

function covarianceFromAxes(axes: GaussianAxes): number[] {
  const out = new Array(9).fill(0);
  for (let k = 0; k < 3; k++) for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) {
    out[i * 3 + j] += axes.directions[k][i] * axes.eigenvalues[k] * axes.directions[k][j];
  }
  return out;
}

export default function GaussianPlot({ sigmas, unit = 'mm' }: { sigmas: Vec3; unit?: string }) {
  const ref = useRef<HTMLCanvasElement | null>(null);
  useEffect(() => {
    const c = ref.current;
    if (!c) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const w = 268, h = 96;
    c.width = w * dpr; c.height = h * dpr;
    c.style.width = `${w}px`; c.style.height = `${h}px`;
    const ctx = c.getContext('2d')!;
    ctx.scale(dpr, dpr);
    ctx.clearRect(0, 0, w, h);
    const padL = 8, padR = 8, padT = 8, padB = 16;
    const plotW = w - padL - padR, plotH = h - padT - padB;
    const maxSigma = Math.max(...sigmas, 1e-5);
    const xMax = maxSigma * 3;
    ctx.strokeStyle = 'rgba(148,163,184,0.18)';
    ctx.lineWidth = 1;
    for (let k = 1; k <= 4; k++) {
      const x = padL + plotW * k / 5;
      ctx.beginPath(); ctx.moveTo(x, padT); ctx.lineTo(x, padT + plotH); ctx.stroke();
    }
    const y0 = padT + plotH;
    ctx.strokeStyle = 'rgba(148,163,184,0.5)';
    ctx.beginPath(); ctx.moveTo(padL, y0); ctx.lineTo(w - padR, y0); ctx.stroke();
    for (let axis = 0; axis < 3; axis++) {
      const sigma = Math.max(1e-5, sigmas[axis]);
      ctx.strokeStyle = COLORS[axis];
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      for (let px = 0; px <= plotW; px += 1) {
        const x = ((px / plotW) * 2 - 1) * xMax;
        const y = Math.exp(-(x * x) / (2 * sigma * sigma));
        const py = padT + plotH * (1 - y);
        if (px === 0) ctx.moveTo(padL + px, py); else ctx.lineTo(padL + px, py);
      }
      ctx.stroke();
    }
    ctx.fillStyle = 'rgba(148,163,184,0.8)';
    ctx.font = '9px ui-monospace, Menlo, monospace';
    ctx.fillText(`x ∈ ±${xMax.toFixed(2)} ${unit} · G(t)=exp(-t²/2σ²)`, padL, h - 3);
  }, [sigmas, unit]);
  return <canvas ref={ref} className="gauss-plot" aria-label="Gaussian decay curves" />;
}
