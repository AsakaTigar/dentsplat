# DentSplat

DentSplat is an open-source, browser-native WebGL2 research prototype for dental 3D Gaussian Splatting and 2D Gaussian Splatting. The project focuses on dental surface representation, geometry fidelity, Gaussian-level inspection and anatomy-aware compression.

[Live demo](https://asakatigar.github.io/dentsplat/) · [Source repository](https://github.com/AsakaTigar/dentsplat)

The default entry opens the Poseidon3D case 000125 mandible. The gallery keeps the dental cases together so a reviewer can begin with the tooth surface before opening the lower-level renderer checks.

![Dental DentSplat gallery](public/assets/previews/gallery-grid.jpg)

![Dental four-way comparison](public/assets/previews/four-way.png)

## Dental assets

| Model | Research focus | Source |
| --- | --- | --- |
| **Mandible 4-Way Benchmark** | Same-camera comparison of gsplat 3DGS, 2DGS, Brush 3DGS and surface sampling | Poseidon3D, case 000125 |
| **Maxillary Arch & Palate** | Full-arch geometry, palatal anatomy and view-dependent appearance | Poseidon3D, case 000114 |
| **Prosthetic Scan Bodies & Preps** | Prepared teeth, ceramic restorations and scan bodies with SH3 appearance | ProsthoObjects3D, case 601 |
| **Translucent 3D Anatomy** | CBCT-derived layer-coded surfel Gaussians and anatomy-aware 10× compression | DentVoxel, case 0095 |

## What can be inspected

- **Dental four-way comparison** keeps the camera and source case aligned while comparing gsplat 3DGS, gsplat 2DGS, Brush 3DGS and the same-source surface sampling baseline.
- **Gaussian Inspector** opens from a tooth surface or by index. It shows position, scale, quaternion, rotation matrix `R`, covariance `Σ`, principal axes, opacity and the complete SH0–SH3 bands.
- **Three-dimensional Gaussian PDF** supports direct dragging and the 1σ, 2σ and 3σ Mahalanobis-radius isosurfaces. The normalized PDF is shown separately from splat alpha amplitude.
- **Dental render modes** include RGB, covariance ellipsoids, center points, heatmap, opacity, scale, estimated normals and depth.
- **CBCT compression comparison** shows Uniform and Anatomy-Aware allocations under the same byte budget. The anatomy-aware path prioritizes tooth structures and the lower alveolar canal.
- **Local import** accepts DSPK packets and binary or ASCII 3DGS PLY files in the browser. Files are decoded locally and are not uploaded.

## Current measurements

The following values come from the recorded Poseidon3D case 000125 comparison. The three trained representations do not yet use equal Gaussian counts, bytes or SH degree.

| Method | Gaussian count | Cloud-to-mesh mean | P95 distance | Normal consistency |
| --- | ---: | ---: | ---: | ---: |
| Brush 3DGS | 28,691 | **0.168 mm** | **0.469 mm** | 0.608 |
| gsplat 3DGS | 80,000 | 0.370 mm | 1.544 mm | 0.672 |
| gsplat 2DGS | 24,198 | 0.416 mm | 1.643 mm | **0.737** |

On the same held-out view split, the recorded rendering results are 38.54 dB PSNR for gsplat 3DGS and 38.48 dB for gsplat 2DGS. These values measure view synthesis under the recorded protocol. They do not establish clinical accuracy.

The dental training images are synthetic PBR renders generated from real scan geometry rather than intraoral photographs. The CBCT scene is generated from labeled volume data and rendered as normal-aligned surface Gaussians. The current comparison is therefore a research visualization study with explicit data and representation boundaries.

## Quick start

The hosted demo needs no local setup. To run the project locally, use Node.js 24 or a compatible current LTS release.

```bash
npm ci
npm run dev
npm run build
```

`npm run dev` starts Vite and prints the local URL. `npm run build` writes the static site to `dist/`.

## Reproduction protocol

The recorded dental training runs used an NVIDIA RTX 5070 Ti, CUDA 12.8, gsplat 1.6.0, 120 rendered views, 105 training views, 15 held-out views and 15,000 optimization steps. The 3DGS run used MCMC with an 80,000-Gaussian cap and SH degree 3. The 2DGS run used surfel training with depth, normal and distortion losses.

The geometry audit uses exact point-to-triangle distances for cloud-to-mesh. The reverse direction uses deterministic area-weighted surface samples. Normal consistency compares the smallest covariance axis with the nearest mesh normal.

The browser assets are quantized or pruned display derivatives. Browser measurements can differ from the FP32 training exports. Equal-count and equal-byte comparisons remain a planned experiment rather than a current claim.

## Data sources and attribution

- **Poseidon3D** supplies the maxillary and mandible scan cases. [Dataset record](https://zenodo.org/records/15608906)
- **ProsthoObjects3D** supplies the prosthetic scan case. [Dataset record](https://zenodo.org/records/18488594)
- **DentVoxel** supplies the labeled CBCT case. [Dataset record](https://figshare.com/articles/dataset/DentVoxel_a_fully_annotated_dental_CBCT_dataset_with_38_instance_anatomical_structures/31239889)

The repository distributes curated DSPK, GLB, JSON, JPG, JPEG and PNG derivatives. It does not include raw NIfTI, raw scan meshes, complete training dumps, checkpoints or patient source data. Attribution, license terms and processing notes are recorded in [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).

## Scope

DentSplat is a research and visualization prototype. Measurements, labels, depth views and CBCT views are provided for technical inspection and do not constitute diagnosis, treatment advice or a medical-device claim.

## License

Project-authored code and documentation use the ISC License. Dataset and asset terms remain those of their respective sources. See [LICENSE](LICENSE) and [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).
