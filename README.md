# DentSplat

**An open-source, zero-install, browser-native WebGL2 showcase and compression benchmark for 3D Gaussian Splatting (3DGS) and 2D Gaussian Splatting (2DGS), with dental depth and general Gaussian benchmarks.**

[**Live demo: https://asakatigar.github.io/dentsplat/**](https://asakatigar.github.io/dentsplat/) · [Source repository](https://github.com/asakatigar/dentsplat)

Open the hosted demo in a WebGL2-capable browser. There is no account, plugin, backend service, or install step for the demo. DentSplat loads compact Gaussian packets directly in the browser and provides synchronized comparisons, inspection tools, and measured compression results.

![Eight-model DentSplat gallery](public/assets/previews/gallery-grid.jpg)

![Synchronized four-way mandible comparison](public/assets/previews/four-way.png)

## Eight-model gallery

The gallery combines four dental scenes with four general Gaussian benchmarks.

| # | Model | Benchmark focus | Source |
| --- | --- | --- | --- |
| 1 | **Prosthetic Scan Bodies & Preps** | Prosthetic geometry, prepared teeth, scan bodies, and view-dependent SH3 materials | ProsthoObjects3D, case 601 |
| 2 | **Maxillary Arch & Palate** | Full-arch dental geometry, palatal anatomy, and synchronized 3DGS/2DGS comparison | Poseidon3D, case 000114 |
| 3 | **Translucent 3D Anatomy** | Layer-coded dental CBCT anatomy and equal-byte 10× compression ablations | DentVoxel, case 0095 |
| 4 | **Mandible 4-Way Benchmark** | Same-camera comparison of two trained representations and a surface baseline | Poseidon3D, case 000125 |
| 5 | **Specular Materials** | Synthetic non-Lambertian materials and higher-order spherical harmonics | NeRF Synthetic |
| 6 | **Lego Technic** | Hard surfaces, sharp silhouettes, and strong specular variation | NeRF Synthetic |
| 7 | **Bonsai** | Fine foliage, real-world capture, and depth variation | Mip-NeRF 360 |
| 8 | **Ficus** | Thin geometry, translucent-looking leaves, and high-frequency detail | NeRF Synthetic |

## Features

- **Synchronized 4-way benchmark.** Compare gsplat MCMC 3DGS, gsplat 2DGS surfels, Brush 3DGS, and an untrained same-source surface-sampling baseline with matched cameras. The gsplat web exports use SH0; the Brush export uses SH1. This is a comparison of the included trained representations, not a claim that every splatting method is implemented.
- **Full, 3×, and 10× compression views.** Load full and pruned DSPK packets, switch between them, and inspect the DentVoxel equal-byte 10× split between uniform and anatomy-aware allocation. A 10× splat-count reduction is approximate on the wire because headers and metadata have fixed overhead.
- **SH0–SH3 rendering.** DSPK supports DC color plus SH1 and higher bands. Full SH3 packets store the 36 SH2/3 coefficients per splat as signed 4-bit values in 18 bytes; together with the 9-byte SH1 payload, an SH1+SH3 record is 47 bytes. Most showcased SH3 packets are **top-opacity 74,000-splat web exports from the 80,000-splat training cap**, not complete 80k clouds. Materials additionally removes spatial outliers beyond a 20-MAD radius; Bonsai uses a conservative 5-MAD subject crop and contains 41,946 splats so distant background Gaussians do not dominate camera fitting.
- **Gaussian inspector.** Select a Gaussian to inspect position, scale, quaternion and rotation matrix, opacity, color, covariance, principal axes, and complete SH0–SH3 coefficient bands. A rotatable 3D view shows constant-Mahalanobis-radius PDF isosurfaces at 1σ/2σ/3σ, separately from splat alpha amplitude. Position, scale, and opacity can be edited, and the current cloud can be exported as a 3DGS PLY with its available SH payload retained.
- **Measured training curves.** Real 1k, 3k, 7k, and 15k checkpoints provide training loss, held-out PSNR, SSIM, LPIPS, and Gaussian counts for the recorded 3DGS and 2DGS runs. Curves are not fabricated for exports that did not record those values.
- **Local DSPK and PLY.** Open local `.dspk` packets or binary/ascii 3DGS `.ply` files without uploading them. The PLY path keeps source values in FP32 and evaluates available SH bands in GPU textures.
- **Rendering and analysis modes.** Inspect RGB, Gaussian ellipsoids, centers, wireframes, opacity, scale, estimated normals, and depth. Split and synchronized-camera views support direct visual comparisons.

### Packet-size targets

The curated DSPK exports are designed for practical browser transfer:

- **10× packets are naturally below 0.5 MB** each.
- **Full and 3× assets target 0.5–3.5 MB** each.
- Metadata, labels, proxies, and legacy files are separate from those per-packet targets.

## Quick start

The hosted demo needs no local setup. For development, use Node.js 24 or a compatible current LTS release and npm:

```bash
npm ci
npm run dev
npm run build
```

`npm run dev` starts Vite and prints the local URL. `npm run build` writes the static site to `dist/`.

## Reproduction summary

The recorded dental and prosthetic training runs used the following environment and recipe:

| Setting | Value |
| --- | --- |
| GPU and host | NVIDIA RTX 5070 Ti, WSL2 Ubuntu 24.04 |
| CUDA / PyTorch | CUDA 12.8 / torch 2.11.0+cu128 |
| Trainer | gsplat 1.6.0 |
| Schedule | 15,000 steps; 120 views at 1024×1024; every eighth view held out (105 train / 15 test) |
| 3DGS | MCMC with `cap_max=80000`, `opacity_reg=0.01`, `scale_reg=0.01`, `sh_degree=3` |
| 2DGS | Surfel training with depth, normal, and distortion losses; `sh_degree=3` |

Recorded final held-out results from `public/assets/training_benchmark.json`:

| Case | 3DGS MCMC: PSNR / SSIM / LPIPS | 2DGS: PSNR / SSIM / LPIPS |
| --- | --- | --- |
| Poseidon3D 000125 mandible | 38.54 dB / 0.9855 / 0.0225 | 38.48 dB / 0.9842 / 0.0234 |
| Poseidon3D 000114 maxilla | 39.79 dB / 0.9936 / 0.0286 | 39.93 dB / 0.9927 / 0.0236 |
| ProsthoObjects3D 601 | 40.10 dB / 0.9937 / 0.0232 | 40.14 dB / 0.9926 / 0.0224 |

Dental training images are synthetic material renders of real scan geometry, not patient photographs. These metrics benchmark view synthesis under that protocol; they are not clinical photography or diagnostic-accuracy results. Browser packets are quantized and sometimes pruned, so browser measurements can differ from the FP32 training results. The 2DGS web representation uses a declared 1% thinness for its third axis; that value is not a learned physical thickness.

The four general scenes were trained locally on the same RTX 5070 Ti / CUDA 12.8 / gsplat 1.6.0 stack for 15,000 steps with `cap_max=80000`, `opacity_reg=0.01`, `scale_reg=0.01`, `sh_degree=3`, random 80,000-point initialization, and `--no-normalize_world_space`. NeRF Synthetic scenes use 350 training / 50 test images; Bonsai uses 255 / 37 at `data_factor=2`. The core command is:

```bash
python examples/simple_trainer.py mcmc \
  --data_dir <colmap-scene> --result_dir <run-directory> \
  --data_factor <1-or-2> --max_steps 15000 --test_every 8 \
  --eval_steps 1000 3000 7000 15000 \
  --ply_steps 1000 3000 7000 15000 --save_ply \
  --init_type random --init_num_pts 80000 \
  --sh_degree 3 --init_opa 0.5 --opacity_reg 0.01 --scale_reg 0.01 \
  --strategy.cap_max 80000 --no-normalize_world_space \
  --disable_viewer --disable_video
```

Real curve data is stored in `public/assets/metrics_materials.json`, `metrics_lego.json`, `metrics_ficus.json`, and `metrics_bonsai.json`. Web exports are then selected by opacity, optionally cropped by a documented MAD radius, quantized, and packed with `tools/ply2dspk.ts`; 3× and 10× packets use deterministic stride decimation.

## Datasets, attribution, and modifications

The curated model assets are **derived, quantized, and modified for browser display**. Processing includes selection of source cases, surface extraction or decimation, synthetic Blender rendering, 3DGS/2DGS training, coordinate alignment, label transfer where available, pruning, SH quantization, DSPK packing, and GLB proxy generation. The source datasets are retained locally and are not redistributed with this repository.

- **Poseidon3D** — Tibor Kubik and Michal Spanel, *Poseidon3D Dataset from Paper Addressing Challenging Teeth Segmentation Cases in 3D Dental Surface Orthodontic Scans*, [Zenodo 15608906](https://zenodo.org/records/15608906), **CC BY 4.0**. Used for the maxillary and mandible gallery scenes and selected legacy dental exports.
- **ProsthoObjects3D** — Lari Mohammad, *ProsthoObjects3D: Three dimensional STL dental dataset of prosthetic objects*, [Zenodo 18488594](https://zenodo.org/records/18488594), DOI [10.5281/zenodo.18488594](https://doi.org/10.5281/zenodo.18488594), **CC BY 4.0**. Used for the prosthetic gallery scene and selected prepared-tooth exports.
- **DentVoxel** — You Zhou, Yan Xu, and Mihai-Adrian Tarce, *DentVoxel: a fully annotated dental CBCT dataset with 38 instance anatomical structures*, [Figshare 31239889](https://figshare.com/articles/dataset/DentVoxel_a_fully_annotated_dental_CBCT_dataset_with_38_instance_anatomical_structures/31239889), DOI [10.6084/m9.figshare.31239889.v4](https://doi.org/10.6084/m9.figshare.31239889.v4), **CC BY 4.0**. Used for the translucent anatomy scene and selected CBCT-derived exports.
- **NeRF Synthetic** — Mildenhall et al., *NeRF: Representing Scenes as Neural Radiance Fields for View Synthesis*, ECCV 2020. Used for Specular Materials, Lego Technic, and Ficus. The bundled data README attributes Materials to elbrujodelatribu ([BlendSwap 10120](https://www.blendswap.com/blend/10120), **CC0 1.0**), Lego to Heinzelnisse ([BlendSwap 11490](https://www.blendswap.com/blend/11490), **CC BY-NC**), and Ficus to Herberhold ([BlendSwap 23125](https://www.blendswap.com/blend/23125), **CC0 1.0**). The Lego source is noncommercial; no commercial-use grant is implied.
- **Mip-NeRF 360** — Barron et al., *Mip-NeRF 360: Unbounded Anti-Aliased Neural Radiance Fields*, CVPR 2022. Used for Bonsai. The official [project page](https://jonbarron.info/mipnerf360/) does not state a dataset-wide license; public Bonsai-derived splat distributions commonly identify the scene as **CC BY 4.0**. This project distributes its own trained and quantized derivative with attribution and does not claim a new license grant from the dataset authors.

Attribution, license links, and change notices must be retained when sharing these assets. See [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md) for the full notices and software attributions.

**Not distributed:** raw training data, NIfTI, large FP32 PLY training dumps, Blender renders, checkpoints, and Teeth3DS+ derivatives. No PLY sample is bundled; the local-import feature accepts user-provided `.ply` files in the browser. `.gitignore` blocks raw/research payloads and allows only curated DSPK, GLB, JSON, JPG/JPEG, and PNG files under `public/assets/`.

## Scope and safety

DentSplat is a research and visualization demo, not a medical device. **No clinical diagnosis, diagnostic-accuracy claim, treatment recommendation, or clinical MPR claim is made.** Depth and normal views are rendering aids, not validated radiological multiplanar reconstruction. Dental measurements and labels are provided for technical inspection only.

Performance observations are tied to the recorded RTX 5070 Ti WSL2 environment and a desktop browser. Mobile, integrated-graphics, and remote-desktop performance are not established benchmarks.

## License

Project-authored code and documentation are released under the **ISC License**, matching the existing `license: "ISC"` package metadata. See [LICENSE](LICENSE). Third-party software retains its original license, and dataset/model assets retain their source terms; the ISC license does not relicense them.

The existing `private: true` npm flag prevents accidental npm publication. It does not restrict use of the ISC-licensed source. Third-party details and attribution are in [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).
