<p align="center">
  <img src="docs/logo.svg" alt="DentSplat" width="420" />
</p>

<h1 align="center">DentSplat</h1>

<p align="center">
  Browser-native WebGL2 3D Gaussian Splatting engine and benchmark suite for dental 3D scans and CBCT.
</p>

<p align="center">
  <a href="https://asakatigar.github.io/dentsplat/"><strong>Live Demo</strong></a> ·
  <a href="public/assets/geometry_metrics.json"><strong>Geometry Metrics</strong></a> ·
  <a href="docs/dentsplat-dental-demo.mp4"><strong>Demo Video</strong></a> ·
  <a href="#overview"><strong>English</strong></a> ·
  <a href="#中文简介"><strong>中文</strong></a>
</p>

---

## Overview

**DentSplat** packs dental 3D Gaussian Splatting (3DGS / 2DGS) reconstructions and oriented CBCT surfel models into a self-describing binary container (`.dspk`) for zero-install WebGL2 rendering, primitive-level inspection, and reproducible geometry/compression benchmarking.

The live deployment focuses on four public dental cases—`Poseidon3D` mandible (`case 000125`) and maxillary arch (`case 000114`), `ProsthoObjects3D` prosthetic scan bodies and preparations (`case 601`), and `DentVoxel v4` labeled CBCT (`case 0095`)—evaluated under a shared coordinate frame and camera rig.

## Features

* **WebGL2 EWA Renderer & Gaussian Lab**: Interactive RGB rasterization, true-covariance ellipsoids (`1σ / 2σ / 3σ` from `Σ = R diag(σ²) Rᵀ`), Gaussian centers, and encoded anatomical importance heatmaps with live SH sheen toggle and cross-section clipping.
* **Gaussian Inspector & Live Editing**: Pick or locate any individual Gaussian to inspect `μ`, `σ`, quaternion, rotation matrix `R`, covariance `Σ`, principal axes, interactive `1σ–3σ` 3D PDF isosurface, screen projection, and SH coefficients (`l=0..3`); edit parameters live and export the modified cloud back to standard 3DGS `.ply`.
* **Native FP32 PLY & DSPK Import**: Load binary or ASCII 3DGS `.ply` or `.dspk` files directly in the browser on an unquantized FP32 shader path, with GPU evaluation for higher-order SH3 bands and lossless export.
* **Multi-Method Synchronized Comparison (`4-Way Compare`)**: 2×2 synchronized-camera viewport comparing **gsplat 3DGS MCMC**, **gsplat 2DGS**, **Brush 3DGS**, and **Surface Sampling** on the same `Poseidon3D case 000125` mandibular scan.
* **Training Curves & Checkpoint Timeline**: Step through 7 real Brush checkpoints from sparse initialization (`25,000` pts) through `1k / 2k / 3k / 5k / 10k / 15k` (`25,581 → 28,694` splats) with dual-viewport comparison against the final model, alongside held-out `105 train / 15 test` trainer curves.
* **Compression & Dental Views**: Iso-byte `10×` Uniform vs. Anatomy-Aware CBCT pruning (`322 KB` each), live browser pixel-readback PSNR/MAE, FDI odontogram selection, anatomical layer opacity sliders, and X/Y/Z cross-section clipping.

## Benchmarks

All quantitative evaluations are reproducible and recorded with source checksums in [`public/assets/geometry_metrics.json`](public/assets/geometry_metrics.json), [`public/assets/training_benchmark.json`](public/assets/training_benchmark.json), and [`public/assets/report.json`](public/assets/report.json).

### Multi-Method Reconstruction (`Poseidon3D case 000125`)

| Method | # Gaussians | SH | Test PSNR (dB) | SSIM | LPIPS | Cloud→Mesh Mean (mm) | P95 (mm) | F@0.5 mm (P / R) | Normal `\|n·n̂\|` |
| :--- | ---: | :---: | ---: | ---: | ---: | ---: | ---: | :---: | ---: |
| **Brush 3DGS** (15k steps) | 28,691 | SH1 | — | — | — | **0.168** | **0.469** | **95.9% / 94.7%** | 0.608 |
| **gsplat 3DGS MCMC** (15k steps) | 80,000 | SH0* | **38.54** | **0.9855** | **0.02245** | 0.370 | 1.544 | 79.2% / 76.5% | 0.672 |
| **gsplat 2DGS** (15k steps) | 24,198 | SH0* | 38.48 | 0.9842 | 0.02340 | 0.416 | 1.643 | 72.9% / 65.0% | **0.737** |
| **Surface Sampling** (0.35 mm, untrained) | 59,808 | SH0 | — | — | — | 0.0002 | 0.0004 | 100.0% / 99.97% | 0.388 |

> **Protocol notes:** Multi-view IOS training uses 120 Blender PBR renders from the ground-truth scan (`105 train / 15 test` held-out split for gsplat 3DGS and 2DGS; Brush CLI does not emit validation logs). Cloud→mesh uses exact point-to-triangle BVH distance; mesh→cloud recall uses 120k deterministic area-weighted surface samples. Methods differ in primitive count and SH degree (web exports marked `*` are packed at SH0; full SH3 dental scenes carry `l=0..3` at 47 B/splat). Held-out view synthesis on `Poseidon3D 000114` maxilla reaches `39.79 dB` (3DGS) / `39.93 dB` (2DGS), and `ProsthoObjects3D 601` reaches `40.10 dB` (3DGS) / `40.14 dB` (2DGS). Desktop timing and training were measured on RTX 5070 Ti / WSL2 / Chromium.

### Compression & Timeline Summary

* **10× Iso-Byte CBCT Pruning (`DentVoxel case 0095`, 11,100 splats / 322 KB)**: Uniform pruning achieves `22.28 dB` overall; Anatomy-Aware allocation trades global PSNR (`19.75 dB`) to lift the mandibular canal (L4) from `27.63 dB → 35.84 dB` and reduce FDI 48–L4 clearance drift from `0.724 mm → 0.427 mm`.
* **3× IOS Decimation (`Poseidon3D case 000125 · Brush`)**: `28,691 → 9,564` splats (`278 KB`), browser readback PSNR `31.04 dB` (full frame) / `26.37 dB` (masked).
* **Brush Checkpoint Trajectory (`1k → 15k`, independent run)**: Cloud→mesh mean shifts `0.078 → 0.166 mm`, F@0.5 mm `99.8/96.2% → 95.6/94.8%`, and normal consistency `0.613 → 0.606` as splat count grows (`25,581 → 28,694`).

## Quick Start

```bash
npm ci
npm run dev           # Local dev server at http://localhost:5177
npm run build         # Production bundle -> dist/
npm run verify:assets # Verify DSPK headers, counts, and SHA-256 checksums
npm run test:dspk     # DSPK container & label-alignment regression tests
npm run test:dspk:sh3 # SH1 + SH3 quantization round-trip tests
npm run test:gaussian # Gaussian covariance, PDF, and PLY round-trip tests
```

GitHub Pages deploys automatically from `main` via [`.github/workflows/deploy.yml`](.github/workflows/deploy.yml) into the `gh-pages` branch.

## Repository Layout

```text
src/engine/        DSPK container codec, WebGL2 EWA shaders, radix/counting sorter, Gaussian math & viewer
src/ui/            Dental model gallery, FDI odontogram, Gaussian Inspector & 3D PDF plots
src/data/          Curated dental scene manifests, anatomical layers & 4-way benchmark definitions
tools/             DSPK packers, decimators, asset verifier & regression test suite
public/assets/     Derived DSPK packets, glTF tooth proxies, preview thumbnails & benchmark JSONs
docs/              Project banner logo and documentation assets
```

## Datasets & Acknowledgments

This repository distributes derived `.dspk` / `.glb` display assets and evaluation metadata only; raw patient NIfTI volumes and source scan meshes are not included.

* **Poseidon3D** (`case 000125` mandible & `case 000114` maxilla, Kubik & Španěl, [Zenodo 15608906](https://zenodo.org/records/15608906)) — CC BY 4.0.
* **ProsthoObjects3D** (`case 601` prosthetic scan bodies & preparations, [Zenodo 18488594](https://zenodo.org/records/18488594)) — CC BY 4.0.
* **DentVoxel v4** (`case 0095`, [Figshare 31239889](https://figshare.com/articles/dataset/DentVoxel_a_fully_annotated_dental_CBCT_dataset_with_38_instance_anatomical_structures/31239889)) — CC BY 4.0.

Project-authored code and documentation are released under the [ISC License](LICENSE). See [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md) for dataset and dependency attributions.

> *Disclaimer: DentSplat is an academic research and visualization prototype, not a medical device. Measurements and views are not intended for clinical diagnosis.*

---

## 中文简介

**DentSplat** 是一个面向牙科三维扫描与 CBCT 数据的浏览器端 WebGL2 3D Gaussian Splatting 渲染与基准测试平台。项目通过自描述二进制容器 `.dspk` 与原生 FP32 `.ply` 解码，实现零安装的高斯体素可视化、单高斯数学属性检查与编辑、多方法同视角对照及可复算几何审计。

* **在线演示**：https://asakatigar.github.io/dentsplat/
* **几何评测日志**：[`public/assets/geometry_metrics.json`](public/assets/geometry_metrics.json)

### 主要功能

* **Gaussian Lab 与单高斯检查器**：支持 RGB、真实协方差椭球（`1σ / 2σ / 3σ`）、中心点云与编码重要性热力图；点击或按编号定位任意高斯即可读取旋转矩阵 `R`、协方差矩阵 `Σ`、主轴特征值、可交互三维 PDF 等值面及 `l=0..3` 球谐系数，支持实时编辑并导出标准 3DGS `.ply`。
* **原生 FP32 PLY 与 SH3 支持**：浏览器本地直接解析 binary / ASCII `.ply` 或 `.dspk`，位置与协方差走 FP32 着色器路径，高阶球谐在 GPU 实时计算。
* **牙科多方法同相机对照（4-Way Compare）**：同一视角与坐标系下同步对比 `gsplat 3DGS MCMC`、`gsplat 2DGS`、`Brush 3DGS` 与 `Surface Sampling` 四种表征，并内置独立重训的 `1k–15k` 检查点时间轴与留出集训练曲线。
* **解剖感知压缩与牙科视图**：支持 CBCT `10×` 同字节（`322 KB`）Uniform / Anatomy-Aware 压缩分屏对比、浏览器像素回读实时 PSNR/MAE、FDI 牙位图联动、解剖层透明度滑块及三轴剖切。

### 核心实验数据

在 `Poseidon3D case 000125` 同一真实下颌扫描网格上的几何与渲染实测如下（精确 point-to-triangle BVH 距离；gsplat 3DGS / 2DGS 采用统一 `105 train / 15 test` Blender 视角划分）：

| 方法 | 高斯数 | 测试集 PSNR / SSIM / LPIPS | Cloud→Mesh Mean | P95 | F@0.5 mm (P / R) | 法线一致性 |
| --- | ---: | :---: | ---: | ---: | :---: | ---: |
| **Brush 3DGS** (15k) | 28,691 | — | **0.168 mm** | **0.469 mm** | **95.9% / 94.7%** | 0.608 |
| **gsplat 3DGS MCMC** (15k) | 80,000 | **38.54 dB** / **0.9855** / **0.02245** | 0.370 mm | 1.544 mm | 79.2% / 76.5% | 0.672 |
| **gsplat 2DGS** (15k) | 24,198 | 38.48 dB / 0.9842 / 0.02340 | 0.416 mm | 1.643 mm | 72.9% / 65.0% | **0.737** |
| **Surface Sampling** (基线) | 59,808 | — | 0.0002 mm | 0.0004 mm | 100.0% / 99.97% | 0.388 |

* **跨病例新视角合成**：`Poseidon3D 000114` 上颌测试 PSNR 达 `39.79 dB`（3DGS）/ `39.93 dB`（2DGS）；`ProsthoObjects3D 601` 修复扫描杆达 `40.10 dB`（3DGS）/ `40.14 dB`（2DGS）。
* **CBCT 10× 同字节压缩（DentVoxel case 0095，322 KB）**：Uniform 全局 PSNR `22.28 dB`；Anatomy-Aware 全局 `19.75 dB`，但将下颌神经管（L4）重建从 `27.63 dB` 提升至 `35.84 dB`，FDI 48–L4 间隙偏差由 `0.724 mm` 降至 `0.427 mm`。
* **Brush 独立时间轴（`1k → 15k`）**：高斯数由 `25,581` 增至 `28,694`，Cloud→Mesh 均距由 `0.078 mm` 变为 `0.166 mm`，法线一致性由 `0.613` 变为 `0.606`。

### 本地运行

```bash
npm ci
npm run dev           # 启动开发服务 http://localhost:5177
npm run build         # 构建生产产物至 dist/
npm run verify:assets # 校验 DSPK 文件头与 SHA-256 哈希
npm run test:dspk     # DSPK 容器与标签一致性测试
npm run test:gaussian # 高斯数学与 PLY 往返回归测试
```

> *声明：本项目仅用于三维图形学与牙科计算成像学术研究及演示，不构成医疗器械或临床诊断依据。公开仓库仅包含按 CC BY 4.0 许可生成的派生 `.dspk` / `.glb` 展示资产，不含原始患者影像数据。*
