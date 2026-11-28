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
      <span className="model-category">{model.source}</span>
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
  const items = models.filter((model) => model.category === 'dental');
  return (
    <div className="gallery">
      <div className="gallery-inner">
        <header className="gallery-bar">
          <div className="gallery-bar-title">
            <span className="eyebrow">Dental 3DGS / 2DGS / CBCT Library</span>
            <div className="gallery-bar-row">
              <h1>Dental Cases</h1>
              <span className="gallery-count">{items.length} curated public assets · WebGL2 local decode</span>
            </div>
          </div>
          <button type="button" className="gallery-import-btn" onClick={onImport}>
            <span className="import-glyph">↥</span>
            <span>Import local .dspk / .ply</span>
          </button>
        </header>

        <div className="model-grid" role="list">
          {items.map((model, index) => (
            <article className={`model-card${selectedId === model.id ? ' selected' : ''}`} key={model.id} role="listitem">
              <button type="button" className="model-card-open" onClick={() => onSelect(model)} aria-label={`Load ${model.name}`}>
                <Preview model={model} />
                <div className="model-card-body">
                  <div className="model-card-meta-top">
                    <span className="model-number">{String(index + 1).padStart(2, '0')} · {model.id}</span>
                    <span className="model-license">{model.license}</span>
                  </div>
                  <h3>{model.name}</h3>
                  <p>{model.description}</p>
                  <div className="model-card-foot">
                    <span>{modelMetricText(metrics[model.id])}</span>
                    <span className="open-label">{loadingId === model.id ? 'Loading…' : 'Open'} <i>→</i></span>
                  </div>
                </div>
              </button>
            </article>
          ))}
        </div>

        <footer className="gallery-footer">
          <span>DentSplat · Clinical WebGL2 Gaussian Workstation</span>
          <span>Poseidon3D · ProsthoObjects3D · DentVoxel v4</span>
        </footer>
      </div>
    </div>
  );
}
