import { useState } from 'react';
import type { ShowcaseMetric, ShowcaseModel } from '../data/showcase.ts';
import { assetUrl } from '../data/showcase.ts';

export const formatBytes = (bytes: number) => bytes >= 1048576
  ? `${(bytes / 1048576).toFixed(2)} MB`
  : `${Math.round(bytes / 1024)} KB`;

export function modelMetricText(metric?: ShowcaseMetric) {
  if (!metric) return 'DSPK · metrics pending';
  const parts: string[] = [];
  const splats = metric.splats;
  const bytes = metric.fullBytes;
  if (typeof splats === 'number' && Number.isFinite(splats)) parts.push(`${splats.toLocaleString('en-US')} splats`);
  if (typeof bytes === 'number' && Number.isFinite(bytes)) parts.push(formatBytes(bytes));
  return parts.length ? parts.join(' · ') : 'DSPK · metrics pending';
}

function Preview({ model }: { model: ShowcaseModel }) {
  const [failed, setFailed] = useState(false);
  return (
    <div className="model-preview">
      {!failed ? (
        <img src={assetUrl(model.preview)} alt={`${model.name} preview`} loading="lazy" onError={() => setFailed(true)} />
      ) : (
        <div className="preview-pending" aria-label="Preview not yet available">
          <span className="preview-orbit" aria-hidden="true"><i /><i /><i /></span>
          <span>Preview pending</span>
        </div>
      )}
      <span className="model-category">{model.categoryLabel}</span>
      <span className="sh-badge">{model.shLabel}</span>
    </div>
  );
}

type Props = {
  models: ShowcaseModel[];
  metrics: Record<string, ShowcaseMetric>;
  selectedId?: string | null;
  loadingId?: string | null;
  onSelect: (model: ShowcaseModel) => void;
  onImport: () => void;
};

export default function ModelGallery({ models, metrics, selectedId, loadingId, onSelect, onImport }: Props) {
  const groups: { category: ShowcaseModel['category']; title: string; subtitle: string }[] = [
    { category: 'dental', title: 'Dental 3DGS', subtitle: 'Patient anatomy, restorative scans and translucent semantics' },
    { category: 'general', title: 'General 3DGS Benchmarks', subtitle: 'Synthetic and real-world scenes for appearance and compression' },
  ];
  return (
    <div className="gallery">
      <section className="gallery-hero">
        <div>
          <span className="eyebrow">Browser-native Gaussian showcase</span>
          <h1>Real scenes.<br /><em>One canvas.</em></h1>
          <p>Explore 3DGS and 2DGS representations, compare compression, replay training and inspect individual Gaussians—without installing a viewer.</p>
        </div>
        <div className="hero-aside">
          <div className="webgl-pill"><i /> WebGL2 · local processing</div>
          <div className="hero-stat"><b>08</b><span>curated models</span></div>
          <div className="hero-stat"><b>04</b><span>benchmark representations</span></div>
          <button type="button" className="import-card" onClick={onImport}>
            <span className="import-icon">↥</span>
            <span><b>Import a local model</b><small>.dspk or .ply · stays on this device</small></span>
          </button>
        </div>
      </section>

      {groups.map((group) => {
        const items = models.filter((model) => model.category === group.category);
        return (
          <section className="gallery-group" key={group.category} aria-labelledby={`group-${group.category}`}>
            <div className="gallery-group-head">
              <div><span className="group-index">{group.category === 'dental' ? '01' : '02'}</span><h2 id={`group-${group.category}`}>{group.title}</h2></div>
              <p>{group.subtitle}</p>
              <span className="group-count">{items.length} models</span>
            </div>
            <div className="model-grid">
              {items.map((model, index) => (
                <article className={`model-card${selectedId === model.id ? ' selected' : ''}`} key={model.id}>
                  <button type="button" className="model-card-open" onClick={() => onSelect(model)} aria-label={`Load ${model.name}`}>
                    <Preview model={model} />
                    <div className="model-card-body">
                      <span className="model-number">{String(index + 1).padStart(2, '0')} / {model.id}</span>
                      <h3>{model.name}</h3>
                      <p>{model.description}</p>
                      <div className="model-meta">
                        <span>{model.source}</span>
                        <span>{model.license}</span>
                      </div>
                      <div className="model-card-foot">
                        <span>{modelMetricText(metrics[model.id])}</span>
                        <span className="open-label">{loadingId === model.id ? 'Loading…' : 'Open model'} <i>↗</i></span>
                      </div>
                    </div>
                  </button>
                </article>
              ))}
            </div>
          </section>
        );
      })}
      <footer className="gallery-footer">
        <span>DentSplat Showcase</span>
        <span>Orbit · Pan · Zoom · Compare · Inspect</span>
      </footer>
    </div>
  );
}
