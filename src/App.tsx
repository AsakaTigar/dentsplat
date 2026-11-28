import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { CSSProperties, PointerEvent as ReactPointerEvent, RefObject } from 'react';
import { DentSplatViewer } from './engine/Viewer.ts';
import type {
  AlphaComposition, BenchResult, ClipAxis, CompressionBenchResult, LabInfo, LabMode,
  PickerHit, Stats, ViewPreset,
} from './engine/Viewer.ts';
import { gaussianPdfAt, isosurfaceAmplitude, type GaussianInspect, type Vec3 } from './engine/gaussian.ts';
import { parseGaussianPly } from './engine/ply.ts';
import { LAYER_RGB, type SplatCloud } from './engine/dspk.ts';
import { CBCT_LAYERS, IOS_LAYERS, LOCAL_LAYER_NAMES, layerSpecsFor, type LayerSpec } from './data/cases.ts';
import {
  FOUR_WAY_MODELS, SHOWCASE_MODELS, assetUrl, normalizeShowcaseManifest,
  type ShowcaseMetric, type ShowcaseModel, type ShowcasePreset,
} from './data/showcase.ts';
import ModelGallery, { formatBytes, modelMetricText } from './ui/ModelGallery.tsx';
import Odontogram, { type ToothMeta } from './ui/Odontogram.tsx';
import GaussianPlot, {
  GaussianDensityPlot, GaussianIsosurfacePlot, MatrixGrid, ProjectionPlot, ShAppearancePlot, ShCoefficientPanel,
} from './ui/GaussianPlot.tsx';

type WorkspaceView = 'gallery' | 'compare' | 'split' | 'training' | 'inspector';
type RenderMode = 'rgb' | 'ellipsoid' | 'centers' | 'heatmap';
type PacketReport = { splats: number; bytes: number; mb: number; sh_degree: number; bytes_per_splat: number };
type SceneReport = {
  full: PacketReport; pruned: PacketReport; bytes_ratio: number;
  proxy?: { bytes: number; kb: number; nodes: number; triangles: number };
  compression_fidelity_mm?: Record<string, number | string>;
  metrics?: Record<string, number | number[]>;
};
type AblationPacket = PacketReport & { file: string; sha256: string; method: string };
type CompressionAblation = {
  source_scene: string;
  base: { file: string; bytes: number; splats: number; sha256: string };
  uniform: AblationPacket;
  anatomy: AblationPacket;
};
type ReportBundle = { scenes?: Record<string, SceneReport>; compression_ablation?: CompressionAblation };
type MetaFile = {
  unit?: string; kind?: string; bbox_min?: number[]; bbox_max?: number[];
  teeth?: Record<string, ToothMeta>; metrics?: Record<string, number | number[]>;
};
type ActiveInfo = {
  id: string; key: string; name: string; category: 'dental' | 'general' | 'compare' | 'training' | 'local';
  dental: boolean; unit: string; source: string; license: string; description: string;
  shDegree: number; hasSH1: boolean; hasSH3: boolean;
  hasAlt: boolean; pairKind: 'full-pruned' | 'equal-byte' | 'checkpoint' | 'none';
  fullUrl: string; prunedUrl: string; fullCount: number; prunedCount: number; fullBytes: number; prunedBytes: number;
};
type TimelineStep = {
  step: number; file: string; bytes: number; splats: number; sha256: string;
  source_ply: string; psnr_db: number | null; loss: number | null;
  sh_degree?: number; kind?: string; note?: string; browser_psnr?: number;
};
type TimelineManifest = {
  schema: string; case: string;
  training: { tool: string; views: number; steps: number; sh_degree: number; export_every: number; independent_rerun: boolean; note: string };
  metrics_note: string; steps: TimelineStep[];
  psnr_note?: { camera: string; renderer: string; reference: string; views: string[]; view_split: string; metric: string };
};
type CurvePoint = {
  step: number; source_step?: number; train_loss: number | null;
  test_psnr: number | null; test_ssim: number | null; test_lpips: number | null;
  num_gaussians: number; train_sec: number;
};
type TrainingCurve = {
  method: string; split: { protocol: string; train_images: number; test_images: number };
  curve: CurvePoint[]; final_test_psnr: number; final_test_ssim: number; final_test_lpips: number;
  train_sec: number; num_gaussians: number;
};
type GeometryAudit = { training_curves?: Record<string, TrainingCurve> };
type BrowserPsnr = {
  schema: string; case: string;
  protocol: { camera: string; renderer: string; reference: string; views: string[]; view_split: string; metric: string };
  results: { step: number; splats: number; views: { view: string; psnr: number }[]; mean: number }[];
};
type QuadItem = { name: string; splats: number; bytes: number };

const NAV_ITEMS: { id: WorkspaceView; label: string }[] = [
  { id: 'gallery', label: 'Model Gallery' },
  { id: 'compare', label: '4-Way Compare' },
  { id: 'split', label: '10× Split' },
  { id: 'training', label: 'Training Curves' },
  { id: 'inspector', label: 'Gaussian Inspector' },
];
const RENDER_MODES: { id: RenderMode; label: string; note: string }[] = [
  { id: 'rgb', label: 'RGB', note: 'Final EWA Gaussian rasterisation' },
  { id: 'ellipsoid', label: 'Ellipsoids', note: 'True-covariance Gaussian surfaces' },
  { id: 'centers', label: 'Centers', note: 'Gaussian center point cloud' },
  { id: 'heatmap', label: 'Heatmap', note: 'Encoded anatomical importance / layer map' },
];
const EMPTY_STATS: Stats = { fps: 0, splats: 0, visible: 0, sortMs: 0, frameMs: 0, bytes: 0, gpu: '—' };
const fmtInt = (value: number) => value.toLocaleString('en-US');
const fmtMB = (bytes: number) => (bytes / 1048576).toFixed(2);
const finite = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value);
const hash = () => location.hash.replace(/^#/, '');
const hashView = (): WorkspaceView | null => {
  const value = hash().split(/[,/]/)[0];
  return NAV_ITEMS.some((item) => item.id === value) ? value as WorkspaceView : null;
};
const hashModel = () => {
  const parts = hash().split(/[,/]/);
  const legacy: Record<string, string> = { A2: 'mandible125', B: 'dentvoxel0095' };
  const id = legacy[parts[0]] ?? parts.find((part) => SHOWCASE_MODELS.some((model) => model.id === part));
  return SHOWCASE_MODELS.find((model) => model.id === id)?.id ?? null;
};

async function fetchJson<T>(url: string): Promise<T> {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`${url}: HTTP ${response.status}`);
  return response.json() as Promise<T>;
}

function layerIdsOf(cloud: SplatCloud) {
  const counts = new Map<number, number>();
  for (let i = 0; i < cloud.count; i++) {
    const id = cloud.misc[i * 4 + 2];
    counts.set(id, (counts.get(id) ?? 0) + 1);
  }
  return [...counts.keys()].sort((a, b) => a - b);
}

function alphasOf(layers: LayerSpec[]) {
  return Object.fromEntries(layers.map((layer) => [layer.id, layer.alpha])) as Record<number, number>;
}

function fittedPresets(min: number[], max: number[], fallback?: ShowcasePreset): ViewPreset[] {
  const center: [number, number, number] = [
    (min[0] + max[0]) / 2, (min[1] + max[1]) / 2, (min[2] + max[2]) / 2,
  ];
  const sphere = Math.hypot(max[0] - min[0], max[1] - min[1], max[2] - min[2]) / 2;
  const radius = fallback?.radius ?? Math.max(4, sphere / Math.sin(16 * Math.PI / 180) * 1.12);
  return [
    { id: 'iso', label: 'Isometric', theta: 24, phi: 16, radius, target: fallback?.target ?? center },
    { id: 'front', label: 'Front', theta: 0, phi: 6, radius, target: center },
    { id: 'side', label: 'Side', theta: 85, phi: 8, radius, target: center },
    { id: 'top', label: 'Top', theta: 0, phi: 78, radius, target: center },
  ];
}

function packetReport(splats: number, bytes: number, shDegree: number): PacketReport {
  return { splats, bytes, mb: +(bytes / 1048576).toFixed(2), sh_degree: shDegree, bytes_per_splat: splats ? +(bytes / splats).toFixed(2) : 0 };
}

function Icon({ name }: { name: string }) {
  const props = { width: 17, height: 17, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 1.7, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const };
  switch (name) {
    case 'upload': return <svg {...props}><path d="M12 16V4M7 9l5-5 5 5M4 20h16" /></svg>;
    case 'fullscreen': return <svg {...props}><path d="M8 3H3v5M16 3h5v5M8 21H3v-5M16 21h5v-5" /></svg>;
    case 'camera': return <svg {...props}><path d="M4 8h3l2-2h6l2 2h3v11H4z" /><circle cx="12" cy="13" r="3" /></svg>;
    case 'reset': return <svg {...props}><path d="M3 12a9 9 0 1 0 3-6.7L3 8" /><path d="M3 3v5h5" /></svg>;
    case 'play': return <svg {...props}><path d="M8 5l11 7-11 7z" /></svg>;
    case 'pause': return <svg {...props}><path d="M8 5v14M16 5v14" /></svg>;
    case 'gaussian': return <svg {...props}><ellipse cx="12" cy="12" rx="9" ry="5" transform="rotate(-30 12 12)" /><ellipse cx="12" cy="12" rx="5" ry="9" transform="rotate(-30 12 12)" /></svg>;
    case 'split': return <svg {...props}><rect x="3" y="4" width="18" height="16" rx="2" /><path d="M12 4v16" /></svg>;
    case 'close': return <svg {...props}><path d="M6 6l12 12M18 6L6 18" /></svg>;
    default: return <svg {...props}><circle cx="12" cy="12" r="8" /></svg>;
  }
}

function VectorHudOverlay({ viewerRef, visible }: { viewerRef: RefObject<DentSplatViewer | null>; visible: boolean }) {
  const [items, setItems] = useState<{ kind: string; a: [number, number]; b: [number, number]; label: string; color: string }[]>([]);
  const svgRef = useRef<SVGSVGElement | null>(null);
  useEffect(() => {
    if (!visible) return;
    let raf = 0, last = 0;
    const tick = (time: number) => {
      if (time - last > 45) { last = time; setItems(viewerRef.current?.getVectorHud() ?? []); }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [viewerRef, visible]);
  if (!visible) return null;
  return (
    <svg ref={svgRef} className="vector-hud" aria-hidden="true">
      {items.map((item, index) => {
        const mx = (item.a[0] + item.b[0]) / 2, my = (item.a[1] + item.b[1]) / 2;
        const lx = Math.max(58, Math.min(mx + 34, (svgRef.current?.clientWidth ?? 800) - 58));
        const ly = Math.max(44, Math.min(my - 26, (svgRef.current?.clientHeight ?? 600) - 44));
        return (
          <g key={`${item.kind}-${index}`}>
            <line x1={item.a[0]} y1={item.a[1]} x2={item.b[0]} y2={item.b[1]} stroke={item.color} strokeWidth="1.5" />
            <line x1={mx} y1={my} x2={lx} y2={ly} stroke={item.color} opacity=".75" />
            <circle cx={item.a[0]} cy={item.a[1]} r="3.5" fill="none" stroke={item.color} strokeWidth="1.5" />
            <circle cx={item.b[0]} cy={item.b[1]} r="3.5" fill="none" stroke={item.color} strokeWidth="1.5" />
            <rect x={lx - 46} y={ly - 13} width="92" height="26" rx="7" className="vector-hud-pill" />
            <text x={lx} y={ly + 4} textAnchor="middle">{item.label}</text>
          </g>
        );
      })}
    </svg>
  );
}

function ViewportGuides({ viewerRef, visible }: { viewerRef: RefObject<DentSplatViewer | null>; visible: boolean }) {
  const [guide, setGuide] = useState<{ axes: { label: string; x: number; y: number }[]; scalePx: number }>({ axes: [], scalePx: 60 });
  useEffect(() => {
    if (!visible) return;
    let raf = 0, last = 0;
    const tick = (time: number) => {
      if (time - last > 45) { last = time; setGuide(viewerRef.current?.getViewportGuide() ?? { axes: [], scalePx: 60 }); }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [viewerRef, visible]);
  if (!visible) return null;
  const axisClass = (label: string) => label === 'L' || label === 'R' ? 'axis-x' : label === 'S' || label === 'I' ? 'axis-y' : 'axis-z';
  return (
    <div className="viewport-guides" aria-hidden="true">
      <div className="physical-scale" style={{ '--scale-width': `${guide.scalePx}px` } as CSSProperties}><span>10 mm</span><i /></div>
      <svg className="orientation-gizmo" viewBox="0 0 72 72">
        <circle cx="36" cy="36" r="27" />
        {guide.axes.map((axis) => <line key={axis.label} x1="36" y1="36" x2={axis.x} y2={axis.y} className={axisClass(axis.label)} />)}
        {guide.axes.map((axis) => <text key={axis.label} x={axis.x} y={axis.y}>{axis.label}</text>)}
      </svg>
    </div>
  );
}

function SplitWipe({ viewerRef, ratio, onRatio }: { viewerRef: RefObject<DentSplatViewer | null>; ratio: number; onRatio: (value: number) => void }) {
  const drag = useRef(false);
  useEffect(() => { if (viewerRef.current) viewerRef.current.splitRatio = ratio; }, [ratio, viewerRef]);
  const move = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (!drag.current) return;
    const rect = event.currentTarget.getBoundingClientRect();
    onRatio(Math.max(0.1, Math.min(0.9, (event.clientX - rect.left) / rect.width)));
  };
  const stop = () => { drag.current = false; };
  return (
    <div className="split-wipe" onPointerMove={move} onPointerUp={stop} onPointerCancel={stop} onLostPointerCapture={stop}>
      <div className="split-wipe-line" style={{ left: `${ratio * 100}%` }} />
      <button
        type="button" className="split-wipe-handle" style={{ left: `${ratio * 100}%` }}
        aria-label="Drag to adjust split ratio"
        onPointerDown={(event) => { drag.current = true; event.currentTarget.setPointerCapture(event.pointerId); }}
      >‹ ›</button>
    </div>
  );
}

function CurveChart({ title, points, color, format, dashed = false }: {
  title: string; points: { step: number; value: number | null }[]; color: string; format: (value: number) => string; dashed?: boolean;
}) {
  const valid = points.filter((point): point is { step: number; value: number } => finite(point.value));
  const segments: { step: number; value: number }[][] = [];
  let segment: { step: number; value: number }[] = [];
  for (const point of points) {
    if (finite(point.value)) segment.push({ step: point.step, value: point.value });
    else if (segment.length) { segments.push(segment); segment = []; }
  }
  if (segment.length) segments.push(segment);
  if (!valid.length) return <div className="curve-empty">{title} was not recorded. Null values are not plotted.</div>;
  const values = valid.map((point) => point.value);
  const minX = Math.min(...points.map((point) => point.step)), maxX = Math.max(...points.map((point) => point.step));
  let minY = Math.min(...values), maxY = Math.max(...values);
  const pad = Math.max(0.001, (maxY - minY) * 0.14);
  minY -= pad; maxY += pad;
  const x = (step: number) => 34 + (maxX === minX ? 0.5 : (step - minX) / (maxX - minX)) * 266;
  const y = (value: number) => 96 - (value - minY) / (maxY - minY || 1) * 76;
  return (
    <svg className="curve-chart" viewBox="0 0 320 122" role="img" aria-label={title}>
      <line x1="34" y1="96" x2="300" y2="96" className="curve-axis" />
      <line x1="34" y1="20" x2="300" y2="20" className="curve-grid" />
      <text x="2" y="24">{format(maxY)}</text><text x="2" y="100">{format(minY)}</text>
      <text x="34" y="116">{fmtInt(minX)}</text><text x="300" y="116" textAnchor="end">{fmtInt(maxX)} steps</text>
      {segments.map((part, index) => (
        <polyline key={index} points={part.map((point) => `${x(point.step)},${y(point.value)}`).join(' ')} fill="none" stroke={color} strokeWidth="2" strokeDasharray={dashed ? '5 4' : undefined} />
      ))}
      {valid.map((point) => <circle key={point.step} cx={x(point.step)} cy={y(point.value)} r="3" fill={color}><title>{`${fmtInt(point.step)} steps · ${format(point.value)}`}</title></circle>)}
    </svg>
  );
}

function PacketRows({ info, report }: { info: ActiveInfo; report: SceneReport | null }) {
  const ratio = info.fullBytes > 0 && info.prunedBytes > 0 ? info.fullBytes / info.prunedBytes : null;
  return (
    <dl className="packet-list">
      <div><dt><i className="packet-dot full" />{info.pairKind === 'equal-byte' ? 'Uniform 10×' : info.pairKind === 'checkpoint' ? 'Checkpoint' : 'Full packet'}</dt><dd>{fmtInt(info.fullCount)} splats<span>{info.fullBytes ? formatBytes(info.fullBytes) : 'size pending'} · SH{info.shDegree}</span></dd></div>
      {info.hasAlt && <div><dt><i className="packet-dot alt" />{info.pairKind === 'equal-byte' ? 'Anatomy-aware 10×' : info.pairKind === 'checkpoint' ? 'Published final' : 'Pruned packet'}</dt><dd>{fmtInt(info.prunedCount)} splats<span>{info.prunedBytes ? formatBytes(info.prunedBytes) : 'size pending'} · SH{report?.pruned.sh_degree ?? info.shDegree}</span></dd></div>}
      {ratio != null && <div><dt>Byte ratio</dt><dd>{ratio.toFixed(2)}×<span>{info.pairKind === 'equal-byte' ? 'equal-byte comparison' : 'full / alternate'}</span></dd></div>}
    </dl>
  );
}

export default function App() {
  const initialModel = useMemo(() => hashModel() ?? 'mandible125', []);
  const initialView = useMemo(() => hashView() ?? 'gallery', []);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const stageRef = useRef<HTMLDivElement | null>(null);
  const shellRef = useRef<HTMLDivElement | null>(null);
  const viewerRef = useRef<DentSplatViewer | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const requestSeq = useRef(0);
  const reportPromise = useRef<Promise<ReportBundle> | null>(null);

  const [view, setView] = useState<WorkspaceView>(initialView);
  const [galleryOpen, setGalleryOpen] = useState(initialView === 'gallery' && !initialModel);
  const [selectedId, setSelectedId] = useState<string | null>(initialModel ?? (initialView === 'inspector' ? 'mandible125' : initialView === 'split' ? 'dentvoxel0095' : null));
  const [hasOpenedViewer, setHasOpenedViewer] = useState(!!initialModel || initialView !== 'gallery');
  const [activeInfo, setActiveInfo] = useState<ActiveInfo | null>(null);
  const [activeLoadKey, setActiveLoadKey] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [loadingId, setLoadingId] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [stats, setStats] = useState<Stats>(EMPTY_STATS);
  const [report, setReport] = useState<SceneReport | null>(null);
  const [reportBundle, setReportBundle] = useState<ReportBundle | null>(null);
  const [showcaseMetrics, setShowcaseMetrics] = useState<Record<string, ShowcaseMetric>>({});
  const [showcaseReady, setShowcaseReady] = useState(false);
  const [meta, setMeta] = useState<MetaFile | null>(null);
  const [layers, setLayers] = useState<LayerSpec[]>([]);
  const [alphas, setAlphas] = useState<Record<number, number>>({});
  const [viewPresets, setViewPresets] = useState<ViewPreset[]>([]);
  const [activePreset, setActivePreset] = useState('iso');

  const [renderMode, setRenderMode] = useState<RenderMode>('rgb');
  const [labMode, setLabMode] = useState<LabMode>('rgb');
  const [labSigma, setLabSigma] = useState<1 | 2 | 3>(1);
  const [labInfo, setLabInfo] = useState<LabInfo | null>(null);
  const [sheen, setSheen] = useState(true);
  const [spin, setSpin] = useState(false);
  const [wire, setWire] = useState(false);
  const [opacity, setOpacity] = useState(1);
  const [variant, setVariant] = useState<'full' | 'pruned'>('full');
  const [split, setSplit] = useState(false);
  const [splitRatio, setSplitRatio] = useState(0.5);
  const [mode, setMode] = useState<'pick' | 'measure'>('pick');
  const [measures, setMeasures] = useState<number[]>([]);
  const [probe, setProbe] = useState<{ mm: number[]; fdi: number } | null>(null);
  const [selected, setSelected] = useState(0);
  const [hidden, setHidden] = useState<number[]>([]);
  const [isolate, setIsolate] = useState(false);
  const [showLesions, setShowLesions] = useState(true);
  const [jaw, setJaw] = useState(0);
  const [clipAxis, setClipAxis] = useState<ClipAxis>(null);
  const [clipOffset, setClipOffset] = useState(0);
  const [clipBand, setClipBand] = useState(1.1);
  const [clipCap, setClipCap] = useState(true);
  const [flip, setFlip] = useState(false);
  const [dragOver, setDragOver] = useState(false);
  const [localName, setLocalName] = useState<string | null>(null);
  const [plyNote, setPlyNote] = useState<string | null>(null);
  const [fullscreen, setFullscreen] = useState(false);

  const [quadItems, setQuadItems] = useState<QuadItem[]>([]);
  const [bench, setBench] = useState<BenchResult | null>(null);
  const [compressionBench, setCompressionBench] = useState<CompressionBenchResult | null>(null);
  const [benching, setBenching] = useState(false);
  const [referenceBenching, setReferenceBenching] = useState(false);
  const [benchError, setBenchError] = useState<string | null>(null);

  const [geometryAudit, setGeometryAudit] = useState<GeometryAudit | null>(null);
  const [timeline, setTimeline] = useState<TimelineManifest | null>(null);
  const [browserPsnr, setBrowserPsnr] = useState<BrowserPsnr | null>(null);
  const [timelineStep, setTimelineStep] = useState<number | null>(null);
  const [timelineCompare, setTimelineCompare] = useState(false);
  const [timelineBusy, setTimelineBusy] = useState(false);
  const [timelinePlay, setTimelinePlay] = useState(false);

  const [gaussian, setGaussian] = useState<GaussianInspect | null>(null);
  const [gaussOriginal, setGaussOriginal] = useState<GaussianInspect | null>(null);
  const [gaussIndexInput, setGaussIndexInput] = useState('0');
  const [alphaMix, setAlphaMix] = useState<AlphaComposition | null>(null);
  const [gaussIsolate, setGaussIsolate] = useState(false);

  const currentModel = useMemo(() => SHOWCASE_MODELS.find((model) => model.id === selectedId) ?? null, [selectedId]);
  const isDental = !!activeInfo?.dental;
  const isGeneral = activeInfo?.category === 'general';
  const isQuad = activeInfo?.category === 'compare';
  const unit = activeInfo?.unit === 'mm' ? 'mm' : 'u';
  const gaussUnit = unit;
  const coordinateLabel = activeInfo?.unit === 'mm' ? '1 unit = 1 mm · Y-up' : 'XYZ coordinates · source units';
  const clipRange = useMemo<[number, number]>(() => {
    const min = meta?.bbox_min, max = meta?.bbox_max;
    if (!min || !max) return [-50, 50];
    const index = clipAxis === 'x' ? 0 : clipAxis === 'y' ? 1 : 2;
    return [Math.floor(min[index]) - 2, Math.ceil(max[index]) + 2];
  }, [meta, clipAxis]);

  const loadReportBundle = useCallback(async () => {
    if (!reportPromise.current) reportPromise.current = fetchJson<ReportBundle>(assetUrl('./assets/report.json'));
    return reportPromise.current;
  }, []);

  useEffect(() => {
    let dead = false;
    void Promise.allSettled([
      fetchJson<unknown>(assetUrl('./assets/showcase.json')).then((value) => {
        if (!dead) setShowcaseMetrics(normalizeShowcaseManifest(value));
      }).finally(() => {
        if (!dead) setShowcaseReady(true);
      }),
      loadReportBundle().then((value) => { if (!dead) setReportBundle(value); }),
      fetchJson<GeometryAudit>(assetUrl('./assets/geometry_metrics.json')).then((value) => { if (!dead) setGeometryAudit(value); }),
      fetchJson<TimelineManifest>(assetUrl('./assets/timeline/timeline.json')).then((value) => { if (!dead) setTimeline(value); }),
      fetchJson<BrowserPsnr>(assetUrl('./assets/timeline/psnr.json')).then((value) => { if (!dead) setBrowserPsnr(value); }),
    ]);
    return () => { dead = true; };
  }, [loadReportBundle]);

  useEffect(() => {
    if (!canvasRef.current) return;
    let viewer: DentSplatViewer;
    try {
      viewer = new DentSplatViewer(canvasRef.current);
    } catch (error) {
      setErr(`WebGL2 could not start: ${String(error)}`);
      setLoading(false);
      return;
    }
    viewer.autoRotate = false;
    viewer.onStats = setStats;
    viewer.onMeasure = (measurement) => {
      if (measurement) setMeasures((list) => [...list, +measurement.mm.toFixed(2)].slice(-8));
    };
    viewer.onPick = (hit: PickerHit) => {
      if (!hit) { setProbe(null); return; }
      setProbe({ mm: [hit.point.x, hit.point.y, hit.point.z].map((value) => +value.toFixed(2)), fdi: hit.fdi });
      if (hit.fdi) setSelected(hit.fdi);
    };
    viewer.onSplatPick = (index) => {
      if (index == null) {
        viewer.clearGaussianSelection();
        setGaussian(null); setGaussOriginal(null); setAlphaMix(null);
        return;
      }
      const info = viewer.selectGaussian(index);
      setGaussian(info); setGaussOriginal(info); setGaussIndexInput(String(index)); setAlphaMix(null);
      setGalleryOpen(false); setHasOpenedViewer(true); setView('inspector');
    };
    viewerRef.current = viewer;
    const debug = window as unknown as { DentSplat?: unknown };
    debug.DentSplat = {
      viewer,
      png: (size?: number) => viewer.renderToDataURL(size ?? 760),
      stats: () => viewer.statsSnapshot(),
      pump: (count?: number) => viewer.pump(count ?? 60),
      selfTest: () => viewer.selfTest(),
      bench: (size?: number) => viewer.bench(size ?? 384),
      gl: () => viewer.renderer.getContext(),
      layer: () => viewer.layer,
      uniforms: () => {
        const flat: Record<string, unknown> = {};
        for (const [key, uniform] of Object.entries(viewer.layer?.u ?? {})) flat[key] = (uniform as { value?: unknown }).value;
        return flat;
      },
      caseId: () => viewer.caseId,
      screen: () => viewer.canvasSize(),
      forceLayout: (width = 1280, height = 800) => {
        for (const selector of ['html', 'body', '#root', '.showcase-shell']) {
          const element = document.querySelector(selector) as HTMLElement | null;
          if (element) { element.style.width = `${width}px`; element.style.height = `${height}px`; }
        }
        viewer.resize();
        return viewer.canvasSize();
      },
    };
    const observer = new ResizeObserver(() => viewer.resize());
    if (stageRef.current) observer.observe(stageRef.current);
    const onResize = () => viewer.resize();
    window.addEventListener('resize', onResize);
    return () => {
      observer.disconnect();
      window.removeEventListener('resize', onResize);
      viewer.dispose();
      viewerRef.current = null;
      delete debug.DentSplat;
    };
  }, []);

  const resetTransient = useCallback(() => {
    setBench(null); setCompressionBench(null); setBenchError(null);
    setGaussian(null); setGaussOriginal(null); setAlphaMix(null); setGaussIsolate(false);
    setSelected(0); setHidden([]); setIsolate(false); setMeasures([]); setProbe(null);
    setJaw(0); setClipAxis(null); setClipOffset(0); setFlip(false);
    setVariant('full'); setSplit(false); setRenderMode('rgb'); setLabMode('rgb'); setSheen(true);
    setSpin(false); setWire(false); setOpacity(1); setShowLesions(true);
    setTimelinePlay(false);
    const viewer = viewerRef.current;
    viewer?.clearGaussianSelection(); viewer?.clearMeasure(); viewer?.clearAudit();
    viewer?.set({ jawGap: 0, sheen: 1, showLesions: true, opacity: 1, hiddenTeeth: [], isolateTooth: false, clip: { axis: null, offset: 0, band: 1.1, cap: true } });
    viewer?.setWireframe(false); viewer?.setVisMode(0); viewer?.setLabMode('rgb'); viewer?.select(0);
  }, []);

  const loadModel = useCallback(async (model: ShowcaseModel, splitMode: boolean) => {
    const viewer = viewerRef.current;
    if (!viewer) return;
    const seq = ++requestSeq.current;
    const key = `${splitMode ? 'split' : 'model'}:${model.id}`;
    setActiveLoadKey(key); setLoadingId(model.id); setLoading(true); setErr(null);
    setActiveInfo(null); setReport(null); setMeta(null); setLayers([]); setAlphas({}); setQuadItems([]);
    resetTransient();
    try {
      let fullUrl = assetUrl(model.full);
      let prunedUrl = model.pruned ? assetUrl(model.pruned) : fullUrl;
      let fullBytes = showcaseMetrics[model.id]?.fullBytes ?? 0;
      let prunedBytes = showcaseMetrics[model.id]?.prunedBytes ?? 0;
      let pairKind: ActiveInfo['pairKind'] = model.pruned ? 'full-pruned' : 'none';
      if (splitMode && model.equalByteSplit) {
        const bundle = reportBundle ?? await loadReportBundle();
        const ablation = bundle.compression_ablation;
        if (!ablation?.uniform || !ablation.anatomy) throw new Error('The equal-byte anatomy ablation is unavailable.');
        fullUrl = assetUrl('./assets/sceneB_10x_uniform.dspk');
        prunedUrl = assetUrl('./assets/sceneB_10x_anatomy.dspk');
        fullBytes = ablation.uniform.bytes; prunedBytes = ablation.anatomy.bytes;
        pairKind = 'equal-byte';
      }
      const sidecar = model.metaUrl ? await fetchJson<MetaFile>(assetUrl(model.metaUrl)).catch(() => null) : null;
      const defaults = alphasOf(model.id === 'dentvoxel0095' ? CBCT_LAYERS : model.category === 'dental' ? IOS_LAYERS : []);
      viewer.caseId = splitMode && pairKind === 'equal-byte' ? 'DENTVOXEL_10X' : model.id;
      await viewer.loadCase({
        fullUrl, prunedUrl, proxyUrl: model.proxyUrl ? assetUrl(model.proxyUrl) : null,
        fullBytes, prunedBytes, defaultLayerAlpha: defaults,
      });
      if (seq !== requestSeq.current) return;
      const cloud = viewer.layer?.cloud;
      const alternate = viewer.layerAlt?.cloud;
      if (!cloud) throw new Error('The packet decoded without a Gaussian layer.');
      const ids = layerIdsOf(cloud);
      const nextLayers = layerSpecsFor(ids);
      const embedded = cloud.meta as unknown as MetaFile;
      const nextMeta: MetaFile = {
        ...embedded, ...sidecar,
        unit: sidecar?.unit ?? embedded.unit ?? (model.category === 'dental' ? 'mm' : 'unknown'),
        kind: sidecar?.kind ?? embedded.kind ?? model.id,
        teeth: { ...(embedded.teeth ?? {}), ...(sidecar?.teeth ?? {}) },
        bbox_min: [...cloud.bboxMin], bbox_max: [...cloud.bboxMax],
      };
      const nextAlphas = alphasOf(nextLayers);
      const hasAlt = pairKind !== 'none' && !!alternate;
      const shDegree = cloud.hasSH3 ? 3 : cloud.hasSH1 ? 1 : 0;
      const nextReport: SceneReport = {
        full: packetReport(cloud.count, fullBytes, shDegree),
        pruned: packetReport(alternate?.count ?? cloud.count, prunedBytes, alternate?.hasSH3 ? 3 : alternate?.hasSH1 ? 1 : 0),
        bytes_ratio: prunedBytes ? +(fullBytes / prunedBytes).toFixed(2) : 0,
        proxy: { bytes: 0, kb: 0, nodes: 0, triangles: 0 }, compression_fidelity_mm: {}, metrics: nextMeta.metrics ?? {},
      };
      const presets = fittedPresets(cloud.bboxMin, cloud.bboxMax, model.preset);
      setReport(nextReport); setMeta(nextMeta); setLayers(nextLayers); setAlphas(nextAlphas); setViewPresets(presets);
      setActivePreset('iso'); setActiveInfo({
        id: model.id, key, name: model.name, category: model.category, dental: model.category === 'dental',
        unit: nextMeta.unit ?? 'unknown', source: model.source, license: model.license, description: model.description,
        shDegree, hasSH1: cloud.hasSH1, hasSH3: cloud.hasSH3, hasAlt, pairKind,
        fullUrl, prunedUrl, fullCount: cloud.count, prunedCount: alternate?.count ?? cloud.count, fullBytes, prunedBytes,
      });
      viewer.setVariant('full', hasAlt); viewer.setLayerAlphaMap(nextAlphas); viewer.flyTo(presets[0]);
      setVariant('full'); setSplit(hasAlt);
      setLabInfo(viewer.setLabMode('rgb'));
      history.replaceState(null, '', view === 'gallery' ? `#${model.id}` : `#${view},${model.id}`);
      setLoading(false); setLoadingId(null);
    } catch (error) {
      if (seq !== requestSeq.current) return;
      if ((error as { name?: string })?.name === 'AbortError') { setLoading(false); setLoadingId(null); return; }
      setErr(String(error instanceof Error ? error.message : error));
      setLoading(false); setLoadingId(null);
    }
  }, [loadReportBundle, reportBundle, resetTransient, showcaseMetrics, view]);

  const requiredLoadKey = useMemo(() => {
    if (!showcaseReady || galleryOpen || !selectedId) return null;
    if (view === 'split') return `split:${selectedId}`;
    if (view === 'gallery' || view === 'inspector') return `model:${selectedId}`;
    return null;
  }, [galleryOpen, selectedId, showcaseReady, view]);

  useEffect(() => {
    if (!requiredLoadKey || activeLoadKey === requiredLoadKey) return;
    const model = SHOWCASE_MODELS.find((item) => item.id === selectedId);
    if (model) void loadModel(model, requiredLoadKey.startsWith('split:'));
  }, [activeLoadKey, loadModel, requiredLoadKey, selectedId]);

  const startQuadCompare = useCallback(async () => {
    const viewer = viewerRef.current;
    if (!viewer) return;
    const seq = ++requestSeq.current;
    setActiveLoadKey('quad'); setLoading(true); setLoadingId(null); setErr(null);
    setActiveInfo(null); setReport(null); setMeta(null); setLayers([]); setAlphas({}); setQuadItems([]);
    resetTransient();
    try {
      viewer.caseId = 'QUAD';
      const items = await viewer.loadQuadComparison(FOUR_WAY_MODELS.map((item) => ({
        name: item.name, url: assetUrl(item.url),
        bytes: item.bytes,
      })));
      if (!items || seq !== requestSeq.current) return;
      setQuadItems(items);
      setMeta({ unit: 'mm', kind: 'quad', teeth: {} });
      setActiveInfo({
        id: 'case125-quad', key: 'quad', name: 'Case 125 · Four-Way Benchmark', category: 'compare', dental: false, unit: 'mm',
        source: 'Poseidon3D · case 000125', license: 'CC BY 4.0',
        description: 'Four real representations of the same mandibular scan, rendered with one synchronized camera and a shared auto-fit.',
        shDegree: 0, hasSH1: true, hasSH3: false, hasAlt: false, pairKind: 'none',
        fullUrl: '', prunedUrl: '', fullCount: items.reduce((sum, item) => sum + item.splats, 0), prunedCount: 0,
        fullBytes: items.reduce((sum, item) => sum + item.bytes, 0), prunedBytes: 0,
      });
      setViewPresets([]); setLoading(false);
      history.replaceState(null, '', '#compare');
    } catch (error) {
      if (seq !== requestSeq.current) return;
      if ((error as { name?: string })?.name === 'AbortError') { setLoading(false); return; }
      setErr(`Four-way comparison failed: ${String(error)}`); setLoading(false);
    }
  }, [reportBundle, resetTransient, showcaseMetrics]);

  useEffect(() => {
    if (view === 'compare' && activeLoadKey !== 'quad') void startQuadCompare();
  }, [activeLoadKey, startQuadCompare, view]);

  const loadTimelineStep = useCallback(async (step: TimelineStep, compareFinal = timelineCompare) => {
    const viewer = viewerRef.current;
    if (!viewer || timelineBusy) return;
    const seq = ++requestSeq.current;
    const key = `timeline:${step.step}:${compareFinal ? 'final' : 'single'}`;
    setActiveLoadKey(key); setTimelineBusy(true); setLoading(true); setErr(null);
    setActiveInfo(null); setReport(null); setMeta(null); setLayers([]); setAlphas({}); setQuadItems([]);
    resetTransient();
    try {
      const finalStep = timeline?.steps[timeline.steps.length - 1];
      const finalBytes = reportBundle?.scenes?.sceneA_trained?.full.bytes ?? finalStep?.bytes ?? step.bytes;
      const finalSplats = reportBundle?.scenes?.sceneA_trained?.full.splats ?? finalStep?.splats ?? step.splats;
      const finalUrl = assetUrl('./assets/sceneA_trained_full.dspk');
      const url = assetUrl(`./assets/${step.file}`);
      viewer.caseId = 'TIMELINE';
      await viewer.loadCase({
        fullUrl: url, prunedUrl: compareFinal ? finalUrl : url, proxyUrl: null,
        fullBytes: step.bytes, prunedBytes: compareFinal ? finalBytes : step.bytes,
      });
      if (seq !== requestSeq.current) return;
      const cloud = viewer.layer?.cloud;
      const alternate = viewer.layerAlt?.cloud;
      if (!cloud) throw new Error('Checkpoint decoded without a Gaussian layer.');
      const nextLayers = layerSpecsFor(layerIdsOf(cloud));
      const nextAlphas = alphasOf(nextLayers);
      const shDegree = cloud.hasSH3 ? 3 : cloud.hasSH1 ? 1 : 0;
      const presets = fittedPresets(cloud.bboxMin, cloud.bboxMax);
      setReport({
        full: packetReport(step.splats, step.bytes, shDegree),
        pruned: packetReport(compareFinal ? finalSplats : step.splats, compareFinal ? finalBytes : step.bytes, shDegree),
        bytes_ratio: compareFinal ? +(step.bytes / finalBytes).toFixed(2) : 0,
      });
      setMeta({ unit: 'mm', kind: 'timeline', teeth: {}, bbox_min: [...cloud.bboxMin], bbox_max: [...cloud.bboxMax] });
      setLayers(nextLayers); setAlphas(nextAlphas); setViewPresets(presets); setActivePreset('iso');
      setActiveInfo({
        id: `timeline-${step.step}`, key, name: `Brush Checkpoint · ${fmtInt(step.step)}`, category: 'training', dental: true, unit: 'mm',
        source: timeline?.training.tool ?? 'Brush', license: 'Poseidon3D · CC BY 4.0',
        description: step.note ?? 'A real exported checkpoint from the independent Brush rerun.',
        shDegree, hasSH1: cloud.hasSH1, hasSH3: cloud.hasSH3, hasAlt: !!compareFinal && !!alternate, pairKind: compareFinal ? 'checkpoint' : 'none',
        fullUrl: url, prunedUrl: compareFinal ? finalUrl : url, fullCount: cloud.count, prunedCount: alternate?.count ?? cloud.count,
        fullBytes: step.bytes, prunedBytes: compareFinal ? finalBytes : step.bytes,
      });
      setTimelineStep(step.step); setTimelineCompare(compareFinal); setSplit(compareFinal); setVariant('full');
      viewer.setVariant('full', compareFinal); viewer.setLayerAlphaMap(nextAlphas); viewer.flyTo(presets[0]);
      setLabInfo(viewer.setLabMode('rgb')); setLoading(false);
      history.replaceState(null, '', '#training');
    } catch (error) {
      if (seq !== requestSeq.current) return;
      setErr(`Checkpoint load failed: ${String(error)}`); setLoading(false);
    } finally {
      if (seq === requestSeq.current) setTimelineBusy(false);
    }
  }, [reportBundle, resetTransient, timeline, timelineBusy, timelineCompare]);

  useEffect(() => {
    if (view !== 'training' || !timeline?.steps.length || activeLoadKey?.startsWith('timeline:')) return;
    void loadTimelineStep(timeline.steps[timeline.steps.length - 1], false);
  }, [activeLoadKey, loadTimelineStep, timeline, view]);

  useEffect(() => {
    if (!timelinePlay) return;
    if (view !== 'training' || !timeline || timelineBusy) return;
    const index = timeline.steps.findIndex((step) => step.step === timelineStep);
    const next = index < 0 ? timeline.steps[0] : timeline.steps[index + 1];
    if (!next) { setTimelinePlay(false); return; }
    const timer = window.setTimeout(() => { void loadTimelineStep(next); }, 1200);
    return () => window.clearTimeout(timer);
  }, [loadTimelineStep, timeline, timelineBusy, timelinePlay, timelineStep, view]);

  const finishLocal = useCallback((name: string, bytes: number, shDegree: number, note: string | null) => {
    const viewer = viewerRef.current;
    const cloud = viewer?.layer?.cloud;
    if (!viewer || !cloud) throw new Error('Local file decoded without a Gaussian layer.');
    const embedded = cloud.meta as unknown as MetaFile;
    const nextLayers = layerSpecsFor(layerIdsOf(cloud));
    const nextAlphas = alphasOf(nextLayers);
    const nextMeta: MetaFile = {
      ...embedded, unit: embedded.unit ?? 'unknown', kind: embedded.kind ?? 'local',
      teeth: embedded.teeth ?? {}, bbox_min: [...cloud.bboxMin], bbox_max: [...cloud.bboxMax],
    };
    const dental = !!Object.keys(nextMeta.teeth ?? {}).length || [1, 2, 3, 4, 7, 8].some((id) => nextLayers.some((layer) => layer.id === id));
    const presets = fittedPresets(cloud.bboxMin, cloud.bboxMax);
    const key = `local:${name}:${Date.now()}`;
    setActiveLoadKey(key); setSelectedId(null); setLocalName(name); setPlyNote(note);
    setReport({ full: packetReport(cloud.count, bytes, shDegree), pruned: packetReport(cloud.count, bytes, shDegree), bytes_ratio: 0 });
    setMeta(nextMeta); setLayers(nextLayers); setAlphas(nextAlphas); setViewPresets(presets); setActivePreset('iso');
    setActiveInfo({
      id: 'LOCAL', key, name, category: 'local', dental, unit: nextMeta.unit ?? 'unknown',
      source: 'Local browser import', license: 'Not asserted', description: note ?? 'Decoded locally from a DSPK packet. No prior case metadata is inherited.',
      shDegree, hasSH1: cloud.hasSH1, hasSH3: cloud.hasSH3, hasAlt: false, pairKind: 'none',
      fullUrl: '', prunedUrl: '', fullCount: cloud.count, prunedCount: cloud.count, fullBytes: bytes, prunedBytes: 0,
    });
    viewer.caseId = 'LOCAL'; viewer.setVariant('full', false); viewer.setLayerAlphaMap(nextAlphas); viewer.flyTo(presets[0]);
    setLabInfo(viewer.setLabMode('rgb')); setHasOpenedViewer(true); setGalleryOpen(false); setView('inspector');
    history.replaceState(null, '', '#LOCAL'); setLoading(false); setLoadingId(null);
  }, []);

  const loadLocalFile = useCallback(async (file: File) => {
    const viewer = viewerRef.current;
    if (!viewer) return;
    const lower = file.name.toLowerCase();
    if (!lower.endsWith('.dspk') && !lower.endsWith('.ply')) {
      setErr('Choose a .dspk or .ply Gaussian file.'); return;
    }
    const seq = ++requestSeq.current;
    setLoading(true); setLoadingId(null); setErr(null); setActiveInfo(null); setReport(null); setMeta(null);
    setLayers([]); setAlphas({}); setQuadItems([]); resetTransient();
    const blobUrl = lower.endsWith('.dspk') ? URL.createObjectURL(file) : null;
    try {
      if (blobUrl) {
        const head = new DataView(await file.arrayBuffer());
        if (head.getUint32(0, true) !== 0x4b505344) throw new Error('Not a valid DSPK file.');
        const shDegree = head.getUint8(6) || ((head.getUint8(5) & 2) ? 3 : (head.getUint8(5) & 1) ? 1 : 0);
        await viewer.loadCase({ fullUrl: blobUrl, prunedUrl: blobUrl, proxyUrl: null, fullBytes: file.size, prunedBytes: file.size });
        if (seq !== requestSeq.current) return;
        finishLocal(file.name, file.size, shDegree, null);
      } else {
        const buffer = await file.arrayBuffer();
        const { cloud, info } = parseGaussianPly(buffer, file.name);
        viewer.loadCloud(cloud, file.size);
        if (seq !== requestSeq.current) return;
        finishLocal(file.name, file.size, info.shDegree, `${info.gaussianFields ? 'FP32 3DGS PLY' : 'Point PLY'} · ${info.format} · SH${info.shDegree} · no inherited FDI/anatomical semantics`);
      }
    } catch (error) {
      if (seq !== requestSeq.current) return;
      setErr(`Local import failed: ${String(error)}`); setLoading(false); setLoadingId(null);
    } finally {
      if (blobUrl) URL.revokeObjectURL(blobUrl);
    }
  }, [finishLocal, resetTransient]);

  const navigate = useCallback((next: WorkspaceView) => {
    setView(next); setGalleryOpen(next === 'gallery'); setErr(null);
    if (next !== 'training') setTimelinePlay(false);
    if (next === 'split' && !selectedId && !localName) setSelectedId('dentvoxel0095');
    if (next === 'inspector' && !selectedId && !localName) setSelectedId('mandible125');
    history.replaceState(null, '', next === 'gallery' ? '#gallery' : `#${next}`);
  }, [localName, selectedId]);

  const openModel = useCallback((model: ShowcaseModel) => {
    setSelectedId(model.id); setLocalName(null); setHasOpenedViewer(true); setGalleryOpen(false); setView('gallery'); setErr(null);
    history.replaceState(null, '', `#${model.id}`);
  }, []);

  useEffect(() => {
    const onHash = () => {
      const modelId = hashModel();
      if (modelId) {
        setSelectedId(modelId); setLocalName(null); setHasOpenedViewer(true); setGalleryOpen(false); setView(hashView() ?? 'gallery');
      } else {
        const next = hashView();
        if (next) navigate(next);
      }
    };
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, [navigate]);

  useEffect(() => {
    const viewer = viewerRef.current;
    if (!viewer || !activeInfo) return;
    viewer.set({
      sheen: sheen ? 1 : 0, opacity,
      jawGap: isDental && activeInfo.id === 'dentvoxel0095' ? jaw : 0,
      showLesions: isDental && showLesions, hiddenTeeth: isDental ? hidden : [], isolateTooth: isDental && isolate,
      clip: { axis: clipAxis, offset: flip ? -clipOffset : clipOffset, band: clipBand, cap: clipCap },
    });
  }, [activeInfo, clipAxis, clipBand, clipCap, clipOffset, flip, hidden, isDental, isolate, jaw, opacity, sheen, showLesions]);
  useEffect(() => { viewerRef.current?.setLayerAlphaMap(alphas); }, [alphas]);
  useEffect(() => { viewerRef.current?.setVariant(variant, split); }, [split, variant]);
  useEffect(() => {
    const viewer = viewerRef.current;
    if (!viewer || !activeInfo) return;
    const mode: LabMode = renderMode === 'heatmap' ? 'rgb' : renderMode;
    setLabMode(mode); setLabInfo(viewer.setLabMode(mode)); viewer.setVisMode(renderMode === 'heatmap' ? 1 : 0);
  }, [activeInfo, renderMode]);
  useEffect(() => { viewerRef.current?.setLabSigma(labSigma); }, [labSigma]);
  useEffect(() => { if (viewerRef.current) viewerRef.current.pickGaussians = view === 'inspector'; }, [view]);
  useEffect(() => { if (viewerRef.current) viewerRef.current.measureMode = mode; }, [mode]);
  useEffect(() => { if (viewerRef.current) viewerRef.current.autoRotate = spin; }, [spin]);
  useEffect(() => { viewerRef.current?.setWireframe(wire); }, [wire]);
  useEffect(() => { viewerRef.current?.select(selected, { pulse: selected > 0 }); }, [selected]);
  useEffect(() => { viewerRef.current?.setGaussianIsolate(gaussIsolate); }, [gaussIsolate]);
  useEffect(() => {
    const raf = requestAnimationFrame(() => viewerRef.current?.resize());
    return () => cancelAnimationFrame(raf);
  }, [galleryOpen, view]);
  useEffect(() => {
    const onChange = () => setFullscreen(!!document.fullscreenElement);
    document.addEventListener('fullscreenchange', onChange);
    return () => document.removeEventListener('fullscreenchange', onChange);
  }, []);

  const goPreset = useCallback((preset: ViewPreset) => {
    setActivePreset(preset.id); viewerRef.current?.flyTo(preset);
    history.replaceState(null, '', `#${activeInfo?.id ?? selectedId ?? 'viewer'},${preset.id}`);
  }, [activeInfo?.id, selectedId]);

  const resetView = useCallback(() => {
    setClipAxis(null); setClipOffset(0); setJaw(0); setIsolate(false); setHidden([]); setSelected(0);
    setAlphas(alphasOf(layers)); setMeasures([]); setProbe(null);
    viewerRef.current?.clearMeasure(); viewerRef.current?.clearAudit();
    if (viewPresets[0]) goPreset(viewPresets[0]);
  }, [goPreset, layers, viewPresets]);

  const runBench = useCallback(async () => {
    const viewer = viewerRef.current;
    if (!viewer || !activeInfo?.hasAlt) return;
    setBenching(true); setBenchError(null); setBench(null);
    try {
      if (document.visibilityState === 'visible') await new Promise<void>((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve())));
      else { viewer.pump(2); await Promise.resolve(); }
      setBench(await viewer.bench(384));
    } catch (error) {
      setBenchError(String(error));
    } finally {
      setBenching(false);
    }
  }, [activeInfo?.hasAlt]);

  const runReferenceBench = useCallback(async () => {
    const viewer = viewerRef.current;
    if (!viewer || !currentModel?.equalByteSplit || !viewer.layer || !viewer.layerAlt) return;
    setReferenceBenching(true); setBenchError(null); setCompressionBench(null);
    try {
      const result = await viewer.benchCompression(
        assetUrl(currentModel.full),
        [{ name: 'Uniform 10×', cloud: viewer.layer.cloud }, { name: 'Anatomy-Aware 10×', cloud: viewer.layerAlt.cloud }],
        viewPresets.slice(0, 4), 48, 4, 256,
      );
      setCompressionBench(result);
    } catch (error) {
      setBenchError(String(error));
    } finally {
      setReferenceBenching(false);
    }
  }, [currentModel, viewPresets]);

  const selectGaussianByIndex = useCallback((raw: string) => {
    const viewer = viewerRef.current;
    const index = Number(raw);
    if (!viewer || !Number.isInteger(index) || index < 0) return;
    const info = viewer.selectGaussian(index, { focus: true });
    if (!info) return;
    setGaussian(info); setGaussOriginal(info); setGaussIndexInput(String(index)); setAlphaMix(null);
  }, []);
  const editGaussian = useCallback((kind: 'position' | 'scale' | 'color', axis: 0 | 1 | 2, value: number) => {
    const viewer = viewerRef.current;
    if (!viewer || !gaussian) return;
    const next = [...(kind === 'position' ? gaussian.center : kind === 'scale' ? gaussian.scales : gaussian.color)] as Vec3;
    next[axis] = value;
    const info = kind === 'position' ? viewer.setGaussianPosition(gaussian.index, next)
      : kind === 'scale' ? viewer.setGaussianScale(gaussian.index, next) : viewer.setGaussianColor(gaussian.index, next);
    if (info) setGaussian(info);
  }, [gaussian]);
  const editGaussianRotation = useCallback((axis: 0 | 1 | 2 | 3, value: number) => {
    const viewer = viewerRef.current;
    if (!viewer || !gaussian) return;
    const next = [...gaussian.quat] as [number, number, number, number];
    next[axis] = value;
    const info = viewer.setGaussianRotation(gaussian.index, next);
    if (info) setGaussian(info);
  }, [gaussian]);
  const editGaussianOpacity = useCallback((value: number) => {
    const info = viewerRef.current?.setGaussianOpacity(gaussian?.index ?? -1, value);
    if (info) setGaussian(info);
  }, [gaussian?.index]);
  const resetGaussian = useCallback(() => {
    const viewer = viewerRef.current;
    if (!viewer || !gaussian || !gaussOriginal) return;
    viewer.setGaussianPosition(gaussian.index, gaussOriginal.center);
    viewer.setGaussianRotation(gaussian.index, gaussOriginal.quat);
    viewer.setGaussianScale(gaussian.index, gaussOriginal.scales);
    viewer.setGaussianColor(gaussian.index, gaussOriginal.color);
    const info = viewer.setGaussianOpacity(gaussian.index, gaussOriginal.alpha);
    if (info) setGaussian(info);
  }, [gaussian, gaussOriginal]);
  const exportPly = useCallback(() => {
    const result = viewerRef.current?.exportPly();
    if (!result) return;
    const url = URL.createObjectURL(new Blob([result.buffer as ArrayBuffer], { type: 'application/octet-stream' }));
    const anchor = document.createElement('a'); anchor.href = url; anchor.download = result.name; anchor.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  }, []);
  const shoot = useCallback(() => {
    const data = viewerRef.current?.snapshot();
    if (!data) return;
    const anchor = document.createElement('a'); anchor.href = data;
    anchor.download = `dentsplat_${activeInfo?.id ?? 'view'}_${Date.now()}.png`; anchor.click();
  }, [activeInfo?.id]);
  const toggleFullscreen = useCallback(() => {
    if (document.fullscreenElement) void document.exitFullscreen();
    else void shellRef.current?.requestFullscreen();
  }, []);
  const toggleHide = useCallback((fdi: number) => {
    setHidden((list) => list.includes(fdi) ? list.filter((item) => item !== fdi) : [...list, fdi]);
  }, []);

  const splitLabels = useMemo<[string, string]>(() => {
    if (activeInfo?.pairKind === 'equal-byte') return ['Uniform 10×', 'Anatomy-aware 10×'];
    if (activeInfo?.pairKind === 'checkpoint') return [`Checkpoint ${timelineStep ?? '—'}`, 'Published final'];
    return ['Full', 'Pruned'];
  }, [activeInfo?.pairKind, timelineStep]);
  const showSplit = !!activeInfo?.hasAlt && split && !isQuad;
  const psnrText = (value: number) => value >= 999 ? '∞ · identical' : `${value.toFixed(2)} dB`;

  const dentalModels = useMemo(() => SHOWCASE_MODELS.filter((model) => model.category === 'dental'), []);

  return (
    <div className="showcase-shell" ref={shellRef}>
      <header className="topbar">
        <div className="topbar-left">
          <button type="button" className="brand" onClick={() => navigate('gallery')} aria-label="DentSplat model gallery">
            <span className="brand-mark"><i /><i /><i /></span>
            <span><b>DentSplat</b><small>CLINICAL 3DGS</small></span>
          </button>
          {!galleryOpen && (view === 'gallery' || view === 'inspector' || view === 'split') && (
            <select
              className="case-select"
              aria-label="Select dental case"
              value={dentalModels.some((model) => model.id === selectedId) ? selectedId ?? '' : ''}
              onChange={(event) => {
                const chosen = dentalModels.find((model) => model.id === event.target.value);
                if (chosen) {
                  setSelectedId(chosen.id);
                  setLocalName(null);
                  setGalleryOpen(false);
                }
              }}
            >
              {dentalModels.map((model) => (
                <option key={model.id} value={model.id}>{model.name}</option>
              ))}
            </select>
          )}
        </div>
        <nav className="topnav" aria-label="Showcase views">
          {NAV_ITEMS.map((item) => (
            <button key={item.id} type="button" className={view === item.id ? 'active' : ''} onClick={() => navigate(item.id)}>{item.label}</button>
          ))}
        </nav>
        <div className="top-actions">
          {!galleryOpen && (
            <button type="button" className="top-action" onClick={shoot} title="Export current viewport snapshot"><Icon name="camera" /><span>Snapshot</span></button>
          )}
          <button type="button" className="top-action" onClick={() => fileInputRef.current?.click()}><Icon name="upload" /><span>Import</span></button>
          <button type="button" className="top-action icon-only" onClick={toggleFullscreen} aria-label={fullscreen ? 'Exit browser fullscreen' : 'Enter browser fullscreen'} title="Browser fullscreen"><Icon name="fullscreen" /></button>
          <input ref={fileInputRef} type="file" accept=".dspk,.ply" hidden onChange={(event) => { const file = event.target.files?.[0]; if (file) void loadLocalFile(file); event.target.value = ''; }} />
        </div>
      </header>

      <main
        className={`workspace view-${view}${galleryOpen ? ' gallery-open' : ''}${activeInfo && !galleryOpen ? ' with-panel' : ''}`}
        onDragOver={(event) => { event.preventDefault(); setDragOver(true); }}
        onDragLeave={(event) => { if (!event.currentTarget.contains(event.relatedTarget as Node)) setDragOver(false); }}
        onDrop={(event) => { event.preventDefault(); setDragOver(false); const file = event.dataTransfer.files?.[0]; if (file) void loadLocalFile(file); }}
      >
        <section className={`viewer-stage${galleryOpen ? ' idle' : ''}`} ref={stageRef} aria-label="Persistent WebGL2 viewer">
          <canvas id="gl" ref={canvasRef} />
          <VectorHudOverlay viewerRef={viewerRef} visible={!!activeInfo && !galleryOpen && !isQuad} />
          <ViewportGuides viewerRef={viewerRef} visible={!!activeInfo && !galleryOpen && !isQuad && isDental && unit === 'mm'} />
          {!galleryOpen && activeInfo && (
            <>
              <div className="viewport-header">
                <div className="viewport-title"><span className="live-dot" /><b>{activeInfo.name}</b><span>{activeInfo.category === 'general' ? 'GENERAL BENCHMARK' : activeInfo.category === 'compare' ? 'SYNCHRONIZED 2×2' : activeInfo.source}</span></div>
                <div className="viewport-stats"><span><b>{stats.fps}</b> FPS</span><span>{fmtInt(stats.splats)} splats</span>{stats.bytes > 0 && <span>{fmtMB(stats.bytes)} MB</span>}<span className="gpu-name">{stats.gpu}</span></div>
              </div>
              {!isQuad && viewPresets.length > 0 && (
                <div className="viewport-presets">
                  {viewPresets.map((preset) => <button key={preset.id} type="button" className={activePreset === preset.id ? 'active' : ''} onClick={() => goPreset(preset)}>{preset.label}</button>)}
                </div>
              )}
              {renderMode !== 'rgb' && (
                <div className="mode-readout"><Icon name="gaussian" /><span>{RENDER_MODES.find((item) => item.id === renderMode)?.label}</span>{labInfo && <small>{fmtInt(labInfo.rendered)} / {fmtInt(labInfo.available)}{labInfo.truncated ? ' · sampled' : ''}</small>}</div>
              )}
              <div className="viewport-corner">
                <span>{coordinateLabel}</span>
                {isDental && selected > 0 && <b>FDI #{selected}</b>}
                {probe && <span>({probe.mm.map((value) => value.toFixed(1)).join(', ')}) {unit}</span>}
              </div>
              {measures.length > 0 && (
                <div className="measure-tags">
                  {measures.slice(-3).map((value, index) => <span key={`${value}-${index}`}>L{index + 1}<b>{value.toFixed(2)} {unit}</b></span>)}
                  <button type="button" onClick={() => { setMeasures([]); viewerRef.current?.clearMeasure(); }}>Clear</button>
                </div>
              )}
              <div className="viewer-dock" role="toolbar" aria-label="Viewport controls">
                <div className="toolbar-modes" aria-label="Gaussian rendering mode">
                  {RENDER_MODES.map((item) => (
                    <button key={item.id} type="button" className={renderMode === item.id ? 'active' : ''} title={item.note} onClick={() => setRenderMode(item.id)}>{item.label}</button>
                  ))}
                </div>
                <span className="toolbar-divider" />
                <button type="button" className={sheen ? 'active' : ''} disabled={!activeInfo?.hasSH1 && !activeInfo?.hasSH3} onClick={() => setSheen((value) => !value)} title="Toggle spherical-harmonic view-dependent sheen">SH</button>
                <button type="button" className={spin ? 'active' : ''} onClick={() => setSpin((value) => !value)} title="Toggle auto rotation">Orbit</button>
                <button type="button" className={mode === 'measure' ? 'active' : ''} onClick={() => setMode((value) => value === 'measure' ? 'pick' : 'measure')} title="Measure 3D distance">Measure</button>
                {activeInfo?.hasAlt && view !== 'split' && (
                  <>
                    <span className="toolbar-divider" />
                    <button type="button" className={variant === 'full' && !split ? 'active' : ''} onClick={() => { setVariant('full'); setSplit(false); }}>Full</button>
                    <button type="button" className={variant === 'pruned' && !split ? 'active' : ''} onClick={() => { setVariant('pruned'); setSplit(false); }}>Pruned</button>
                    <button type="button" className={split ? 'active' : ''} onClick={() => setSplit((value) => !value)}>Split</button>
                  </>
                )}
                {activeInfo?.hasAlt && !isQuad && (
                  <>
                    <span className="toolbar-divider" />
                    <button type="button" className="bench-button" disabled={benching} onClick={() => void runBench()}>{benching ? 'Reading…' : 'Live PSNR'}</button>
                  </>
                )}
                <span className="toolbar-divider" />
                <button type="button" className="dock-icon" onClick={resetView} title="Reset view"><Icon name="reset" /></button>
              </div>
              {isQuad && (
                <div className="quad-overlay">
                  {quadItems.map((item) => (
                    <div className="quad-label" key={item.name}><b>{item.name}</b><span>{fmtInt(item.splats)} splats{item.bytes ? ` · ${formatBytes(item.bytes)}` : ' · DSPK'}</span></div>
                  ))}
                </div>
              )}
              {showSplit && (
                <>
                  <SplitWipe viewerRef={viewerRef} ratio={splitRatio} onRatio={setSplitRatio} />
                  <span className="split-tag left">{splitLabels[0]}</span><span className="split-tag right">{splitLabels[1]}</span>
                </>
              )}
              {renderMode === 'heatmap' && (
                <div className="heatmap-legend"><b>ENCODED IMPORTANCE</b><span><i style={{ background: '#ef4444' }} />High</span><span><i style={{ background: '#f59e0b' }} />Medium</span><span><i style={{ background: '#38bdf8' }} />Low</span></div>
              )}
            </>
          )}
          {loading && <div className="viewer-overlay"><span className="loader-ring" /><b>Loading Gaussian scene</b><span>{loadingId ? SHOWCASE_MODELS.find((model) => model.id === loadingId)?.name : activeInfo?.name ?? 'Decoding packet…'}</span></div>}
          {err && <div className="viewer-overlay error"><b>Scene unavailable</b><span>{err}</span><button type="button" onClick={() => navigate('gallery')}>Back to Model Gallery</button></div>}
        </section>

        {galleryOpen && <ModelGallery models={SHOWCASE_MODELS} metrics={showcaseMetrics} selectedId={selectedId} loadingId={loadingId} onSelect={openModel} onImport={() => fileInputRef.current?.click()} />}

        {!galleryOpen && activeInfo && (
          <aside className={`side-panel panel-${view}`}>
            {view === 'gallery' && (
              <>
                <div className="panel-heading"><span className="eyebrow">Selected model</span><h2>{activeInfo.name}</h2><p>{activeInfo.description}</p></div>
                <div className="tag-row"><span>{currentModel?.categoryLabel ?? 'Local import'}</span><span>SH{activeInfo.shDegree}</span><span>{activeInfo.unit === 'mm' ? 'millimetres' : 'XYZ / unknown units'}</span></div>
                <PacketRows info={activeInfo} report={report} />
                <div className="panel-section"><h3>Provenance</h3><dl className="kv-list"><dt>Source</dt><dd>{activeInfo.source}</dd><dt>License</dt><dd>{activeInfo.license}</dd><dt>Renderer</dt><dd>WebGL2 · EWA splatting</dd></dl>{currentModel?.sourceUrl && <a className="source-link" href={currentModel.sourceUrl} target="_blank" rel="noreferrer">Open source dataset ↗</a>}</div>
                {isGeneral && <div className="info-note">General benchmark: dental FDI, odontogram and anatomical layer controls are hidden. Coordinates remain in the source XYZ frame; no millimetre scale is assumed.</div>}
                {isDental && (
                  <>
                    <div className="panel-section"><h3>Dental selection</h3><Odontogram teeth={meta?.teeth ?? {}} selected={selected} hidden={hidden} onSelect={(fdi) => { setSelected(fdi); if (fdi) viewerRef.current?.focusTooth(fdi); }} onToggleHide={toggleHide} />{!Object.keys(meta?.teeth ?? {}).length && <p className="panel-note">No FDI sidecar is asserted for this packet. Controls remain available for embedded labels when present.</p>}<div className="button-row"><button type="button" className={isolate ? 'active' : ''} onClick={() => setIsolate((value) => !value)}>Isolate</button><button type="button" onClick={() => { setHidden([]); setIsolate(false); setSelected(0); }}>Full arch</button><button type="button" className={wire ? 'active' : ''} onClick={() => setWire((value) => !value)}>Wireframe</button></div></div>
                    <div className="panel-section"><h3>Anatomical layers</h3>{layers.map((layer) => <div className="slider-row" key={layer.id}><label><i style={{ background: layer.color }} />{layer.en}<b>{Math.round((alphas[layer.id] ?? 1) * 100)}%</b></label><input type="range" min={0} max={1} step={0.01} value={alphas[layer.id] ?? 1} onChange={(event) => setAlphas((map) => ({ ...map, [layer.id]: Number(event.target.value) }))} /></div>)}<div className="slider-row"><label>Global opacity<b>{Math.round(opacity * 100)}%</b></label><input type="range" min={0.25} max={1} step={0.01} value={opacity} onChange={(event) => setOpacity(Number(event.target.value))} /></div></div>
                  </>
                )}
                <details className="panel-details"><summary>Section plane</summary><div className="button-row">{([['x', 'X'], ['y', 'Y'], ['z', 'Z'], [null, 'Off']] as [ClipAxis, string][]).map(([axis, label]) => <button key={label} type="button" className={clipAxis === axis ? 'active' : ''} onClick={() => { setClipAxis(axis); if (axis && axis !== clipAxis) setClipOffset(0); }}>{label}</button>)}</div><div className="slider-row"><label>Offset<b>{clipOffset.toFixed(1)} {unit}</b></label><input type="range" min={clipRange[0]} max={clipRange[1]} step={0.5} value={clipOffset} disabled={!clipAxis} onChange={(event) => setClipOffset(Number(event.target.value))} /></div><label className="check-row"><input type="checkbox" checked={clipCap} onChange={(event) => setClipCap(event.target.checked)} />Solid section cap</label></details>
                {plyNote && <div className="info-note">{plyNote}</div>}
              </>
            )}

            {view === 'compare' && (
              <>
                <div className="panel-heading"><span className="eyebrow">Case 000125</span><h2>Four real representations</h2><p>One camera, one coordinate frame and one synchronized auto-fit. Every tile is a real DSPK packet.</p></div>
                <div className="compare-list">{FOUR_WAY_MODELS.map((item) => { const loaded = quadItems.find((entry) => entry.name === item.name); return <div key={item.id}><span className="compare-index">{item.shLabel}</span><span><b>{item.name}</b><small>{item.note}</small></span><strong>{loaded ? fmtInt(loaded.splats) : '—'}<small>{loaded?.bytes ? formatBytes(loaded.bytes) : 'DSPK'}</small></strong></div>; })}</div>
                <div className="info-note">Orbit, pan and zoom affect all four viewports together. The Viewer fits the union of their bounds when the comparison loads.</div>
                <div className="panel-section"><h3>What is being compared</h3><p className="panel-note">gsplat 3DGS and 2DGS are locally trained web exports. Brush 3DGS is the trained anisotropic representation. Surface Sampling is the untrained same-source baseline.</p></div>
                <button type="button" className="primary-button" onClick={() => void startQuadCompare()}>Reload synchronized comparison</button>
              </>
            )}

            {view === 'split' && (
              <>
                <div className="panel-heading"><span className="eyebrow">Compression workspace</span><h2>{activeInfo.pairKind === 'equal-byte' ? 'Equal-byte 10× ablation' : 'Full / pruned split'}</h2><p>{activeInfo.pairKind === 'equal-byte' ? 'Uniform retention versus anatomy-aware retention at the same count and byte budget.' : 'Drag the divider in the viewport. Both packets share the same camera and render path.'}</p></div>
                <PacketRows info={activeInfo} report={report} />
                {!activeInfo.hasAlt && <div className="warning-note">This model has no alternate packet. Live PSNR and split wipe are disabled rather than comparing a packet with itself.</div>}
                {activeInfo.hasAlt && <div className="panel-section"><h3>Live browser readback</h3><button type="button" className="primary-button" disabled={benching} onClick={() => void runBench()}>{benching ? 'Reading pixels…' : 'Measure current pair · 384²'}</button>{bench && <dl className="kv-list result-list"><dt>Whole frame</dt><dd>{psnrText(bench.psnr)}</dd><dt>In content mask</dt><dd>{psnrText(bench.psnrInMask)}</dd><dt>MAE</dt><dd>{bench.mae.toFixed(4)}</dd><dt>Identical pixels</dt><dd>{(bench.identicalFraction * 100).toFixed(2)}%</dd><dt>Determinism control</dt><dd>{psnrText(bench.psnrSelf)}</dd></dl>}{benchError && <p className="panel-note error-text">{benchError}</p>}<p className="panel-note">PSNR is recomputed from actual WebGL pixels. It is not a trainer metric or a prepopulated score.</p></div>}
                {currentModel?.equalByteSplit && <div className="panel-section"><h3>Full-reference benchmark</h3><p className="panel-note">Optional fixed-view, per-layer comparison against the complete DentVoxel packet.</p><button type="button" className="secondary-button" disabled={referenceBenching} onClick={() => void runReferenceBench()}>{referenceBenching ? 'Rendering fixed views…' : 'Run full-reference bench'}</button>{compressionBench && <div className="reference-results">{compressionBench.candidates.map((candidate) => <div key={candidate.name}><b>{candidate.name}</b><span>Overall {psnrText(candidate.overall.psnr)} · MAE {candidate.overall.mae}</span><span>Teeth {candidate.layers[1] ? psnrText(candidate.layers[1].psnr) : '—'} · IAN {candidate.layers[4] ? psnrText(candidate.layers[4].psnr) : '—'}</span></div>)}</div>}</div>}
              </>
            )}

            {view === 'training' && (
              <>
                <div className="panel-heading"><span className="eyebrow">Real artifacts only</span><h2>Training curves & checkpoints</h2><p>Held-out trainer curves are separate from browser-rendered PSNR. Missing loss stays missing.</p></div>
                <div className="panel-section"><h3>Brush checkpoint playback</h3>{timeline ? <><div className="button-row"><button type="button" className="primary-button" disabled={timelineBusy} onClick={() => setTimelinePlay((value) => !value)}><Icon name={timelinePlay ? 'pause' : 'play'} />{timelinePlay ? 'Pause' : 'Play sequence'}</button><span className="panel-note">1.2 s / checkpoint</span></div><div className="checkpoint-grid">{timeline.steps.map((step) => <button key={step.step} type="button" className={timelineStep === step.step ? 'active' : ''} disabled={timelineBusy} onClick={() => void loadTimelineStep(step)}><b>{step.step === 0 ? 'S0' : `${step.step / 1000}k`}</b><span>{fmtInt(step.splats)}</span><small>{formatBytes(step.bytes)}</small></button>)}</div><label className="check-row"><input type="checkbox" checked={timelineCompare} onChange={(event) => { const next = event.target.checked; setTimelineCompare(next); const step = timeline.steps.find((item) => item.step === timelineStep); if (step) void loadTimelineStep(step, next); }} />Split checkpoint against published final</label><p className="panel-note">{timeline.training.note}</p><p className="panel-note">{timeline.metrics_note}</p></> : <p className="panel-note">timeline.json is unavailable.</p>}</div>
                <div className="panel-section"><h3>Held-out trainer curves</h3>{geometryAudit?.training_curves ? Object.entries(geometryAudit.training_curves).map(([key, curve]) => <div className="training-card" key={key}><div><b>{key.includes('2dgs') ? '2DGS · surfel' : 'gsplat 3DGS · MCMC'}</b><span>{curve.split.train_images} train / {curve.split.test_images} test</span></div><h4>Held-out PSNR</h4><CurveChart title="Held-out PSNR" points={curve.curve.map((point) => ({ step: point.step, value: point.test_psnr }))} color="#7dd3fc" format={(value) => `${value.toFixed(1)} dB`} /><h4>Training loss</h4><CurveChart title="Training loss" points={curve.curve.map((point) => ({ step: point.step, value: point.train_loss }))} color="#c4b5fd" format={(value) => value.toFixed(4)} /><div className="training-final"><span>Final PSNR <b>{curve.final_test_psnr.toFixed(2)}</b></span><span>SSIM <b>{curve.final_test_ssim.toFixed(4)}</b></span><span>LPIPS <b>{curve.final_test_lpips.toFixed(4)}</b></span></div></div>) : <p className="panel-note">geometry_metrics.json has not loaded.</p>}</div>
                <div className="panel-section"><h3>Browser PSNR · not held-out verified</h3>{browserPsnr ? <><CurveChart title="Browser PSNR" points={browserPsnr.results.map((result) => ({ step: result.step, value: result.mean }))} color="#fbbf24" format={(value) => `${value.toFixed(2)} dB`} dashed /><p className="panel-note">{browserPsnr.protocol.metric}. {browserPsnr.protocol.view_split}. Reference: {browserPsnr.protocol.reference}.</p><div className="browser-psnr-list">{browserPsnr.results.map((result) => <span key={result.step}><b>{result.step / 1000}k</b>{result.mean.toFixed(2)} dB</span>)}</div></> : <p className="panel-note">Browser PSNR manifest is unavailable.</p>}</div>
                <div className="panel-section"><h3>Unrecorded timeline metrics</h3><p className="panel-note">Timeline loss and trainer PSNR are null in the source manifest and are not plotted. The separate browser PSNR curve above uses its own stated protocol.</p></div>
              </>
            )}

            {view === 'inspector' && (
              <>
                <div className="panel-heading"><span className="eyebrow">Gaussian Inspector</span><h2>{gaussian ? `Gaussian #${gaussian.index}` : 'Select a Gaussian'}</h2><p>{gaussian ? 'Actual packet values, covariance and appearance coefficients.' : 'Click a center in the viewport or locate one by index.'}</p></div>
                {!gaussian ? <div className="inspector-empty"><Icon name="gaussian" /><p>Ellipsoids expose true covariance; Centers makes individual splats easier to pick.</p><div className="index-picker"><input type="number" min={0} max={Math.max(0, stats.splats - 1)} value={gaussIndexInput} onChange={(event) => setGaussIndexInput(event.target.value)} onKeyDown={(event) => { if (event.key === 'Enter') selectGaussianByIndex(gaussIndexInput); }} aria-label="Gaussian index" /><button type="button" className="primary-button" onClick={() => selectGaussianByIndex(gaussIndexInput)}>Locate</button></div></div> : (
                  <>
                    <div className="gaussian-badges"><span>{gaussian.precision === 'fp32' ? 'FP32 RAW' : 'DSPK QUANTIZED'}</span>{isDental && <span>FDI {gaussian.fdi || '—'}</span>}{isDental && <span>{LOCAL_LAYER_NAMES[gaussian.layer] ?? `Layer ${gaussian.layer}`}</span>}<span>SH{gaussian.shDegree}</span></div>
                    <dl className="kv-list gaussian-kv"><dt>Position μ</dt><dd>{gaussian.center.map((value) => value.toFixed(3)).join(', ')} {gaussUnit}</dd><dt>Scale σ</dt><dd>{gaussian.scales.map((value) => value.toFixed(4)).join(', ')} {gaussUnit}</dd><dt>Quaternion WXYZ</dt><dd>{[gaussian.quat[3], ...gaussian.quat.slice(0, 3)].map((value) => value.toFixed(3)).join(' / ')}</dd><dt>Opacity</dt><dd>{gaussian.alpha.toFixed(3)}</dd><dt>RGB DC</dt><dd>{gaussian.color.map((value) => value.toFixed(3)).join(' / ')}</dd></dl>
                    <div className="panel-section"><h3>Principal axes & 3D PDF</h3><GaussianPlot sigmas={gaussian.axes.sigmas} unit={gaussUnit} /><GaussianIsosurfacePlot axes={gaussian.axes} alpha={gaussian.alpha} sigmaRadius={labSigma} unit={gaussUnit} /><p className="panel-note">The surface is dᵀΣ⁻¹d = ρ². Its splat amplitude is α·exp(−ρ²/2); the normalized spatial PDF uses the same covariance and is shown separately.</p><div className="sigma-picker">{([1, 2, 3] as const).map((value) => <button key={value} type="button" className={labSigma === value ? 'active' : ''} onClick={() => setLabSigma(value)}>{value}σ</button>)}</div><GaussianDensityPlot center={gaussian.center} covariance={gaussian.covariance} axes={gaussian.axes} alpha={gaussian.alpha} unit={gaussUnit} /><p className="panel-note">PDF peak {gaussianPdfAt(gaussian.center, gaussian.center, gaussian.covariance).toExponential(2)} {gaussUnit}⁻³ · {labSigma}σ amplitude {isosurfaceAmplitude(gaussian.alpha, labSigma).toFixed(4)}</p></div>
                    {unit === 'mm' && <div className="panel-section"><h3>Screen projection</h3><ProjectionPlot viewer={viewerRef.current} index={gaussian.index} /></div>}
                    <div className="panel-section"><h3>Covariance Σ ({gaussUnit}²)</h3><div className="cov-grid">{[0, 1, 2].map((row) => [0, 1, 2].map((column) => <span key={`${row}-${column}`} className={row === column ? 'diag' : ''}>{gaussian.covariance[row * 3 + column].toExponential(2)}</span>))}</div><div className="eigen-list">{gaussian.axes.sigmas.map((sigma, index) => <span key={index}>σ{index + 1} {sigma.toFixed(4)} {gaussUnit}</span>)}</div></div>
                    <div className="panel-section"><h3>Rotation R (quaternion → matrix)</h3><MatrixGrid values={gaussian.rotation} label="Gaussian rotation matrix" /><div className="eigen-list">{gaussian.axes.directions.map((direction, index) => <span key={index}>e{index + 1} [{direction.map((value) => value.toFixed(3)).join(', ')}]</span>)}</div><p className="panel-note">Σ = R diag(σx², σy², σz²) Rᵀ. Principal directions are eigenvectors ordered by descending eigenvalue.</p></div>
                    <ShCoefficientPanel gaussian={gaussian} />
                    {gaussian.sh1 && <details className="panel-details" open><summary>SH1 appearance</summary><ShAppearancePlot sh1={gaussian.sh1} base={gaussian.color} /></details>}
                    <div className="panel-section"><h3>Live edit</h3>{([0, 1, 2] as const).map((axis) => <div className="slider-row" key={`p${axis}`}><label>μ {['X', 'Y', 'Z'][axis]}<b>{gaussian.center[axis].toFixed(3)}</b></label><input type="range" min={(gaussOriginal?.center[axis] ?? gaussian.center[axis]) - 10} max={(gaussOriginal?.center[axis] ?? gaussian.center[axis]) + 10} step={0.01} value={gaussian.center[axis]} onChange={(event) => editGaussian('position', axis, Number(event.target.value))} /></div>)}{([0, 1, 2] as const).map((axis) => <div className="slider-row" key={`s${axis}`}><label>σ {['X', 'Y', 'Z'][axis]}<b>{gaussian.scales[axis].toFixed(4)}</b></label><input type="range" min={0.002} max={2} step={0.001} value={Math.min(2, Math.max(0.002, gaussian.scales[axis]))} onChange={(event) => editGaussian('scale', axis, Number(event.target.value))} /></div>)}<div className="slider-row"><label>Opacity α<b>{gaussian.alpha.toFixed(3)}</b></label><input type="range" min={0} max={1} step={0.005} value={gaussian.alpha} onChange={(event) => editGaussianOpacity(Number(event.target.value))} /></div>{(['R', 'G', 'B'] as const).map((name, axis) => <div className="slider-row" key={name}><label>DC {name}<b>{gaussian.color[axis].toFixed(3)}</b></label><input type="range" min={0} max={1} step={0.005} value={gaussian.color[axis]} onChange={(event) => editGaussian('color', axis as 0 | 1 | 2, Number(event.target.value))} /></div>)}</div>
                    {unit === 'mm' && <div className="panel-section"><button type="button" className="secondary-button" onClick={() => setAlphaMix(viewerRef.current?.alphaComposition(gaussian.index, 6) ?? null)}>Analyze pixel blending</button>{alphaMix && <><p className="panel-note">Coverage {(alphaMix.coverage * 100).toFixed(1)}% · {alphaMix.contributors.length} contributors</p><div className="alpha-list">{alphaMix.contributors.map((contributor) => <div key={contributor.index}><span>#{contributor.index}</span><span>z {contributor.depthMm.toFixed(1)} mm</span><span>α {contributor.alpha.toFixed(3)}</span><b>{(contributor.weight * 100).toFixed(1)}%</b></div>)}</div></>}</div>}
                    <div className="button-row inspector-actions"><button type="button" onClick={() => viewerRef.current?.selectGaussian(gaussian.index, { focus: true })}>Focus</button><button type="button" className={gaussIsolate ? 'active' : ''} onClick={() => setGaussIsolate((value) => !value)}>{gaussIsolate ? 'Exit isolation' : 'Isolate'}</button><button type="button" onClick={resetGaussian} disabled={!gaussOriginal}>Reset edit</button><button type="button" onClick={exportPly}>Export PLY</button></div>
                    <div className="index-picker selected-index"><input type="number" min={0} max={Math.max(0, stats.splats - 1)} value={gaussIndexInput} onChange={(event) => setGaussIndexInput(event.target.value)} onKeyDown={(event) => { if (event.key === 'Enter') selectGaussianByIndex(gaussIndexInput); }} aria-label="Selected Gaussian index" /><button type="button" className="secondary-button" onClick={() => selectGaussianByIndex(gaussIndexInput)}>Locate index</button></div>
                    {isGeneral && <div className="info-note">General scene values use source XYZ units. Dental FDI and layer identity are not shown.</div>}
                  </>
                )}
              </>
            )}
          </aside>
        )}

        {dragOver && <div className="drop-mask"><Icon name="upload" /><b>Drop local Gaussian model</b><span>.dspk or .ply · decoded in this browser · never uploaded</span></div>}
      </main>

      <footer className="statusbar"><span><i className="status-dot" />{activeInfo && !galleryOpen ? activeInfo.name : 'Model Gallery'}</span><span className="status-spacer" /><span>{activeInfo && !galleryOpen ? `${coordinateLabel} · Sort ${stats.sortMs.toFixed(2)} ms` : '4 dental cases · zero install'}</span></footer>
    </div>
  );
}
