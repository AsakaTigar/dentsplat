<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/logo-dark.svg" />
    <source media="(prefers-color-scheme: light)" srcset="docs/logo.svg" />
    <img src="docs/logo.svg" alt="DentSplat" width="420" height="97" />
  </picture>
</p>

<p align="center">
  面向牙科三维扫描与 CBCT 数据的浏览器原生 WebGL2 3D Gaussian Splatting 渲染与基准测试平台。
</p>

<p align="center">
  <a href="https://asakatigar.github.io/dentsplat/"><strong>在线演示</strong></a> ·
  <a href="public/assets/geometry_metrics.json"><strong>几何评测日志</strong></a> ·
  <a href="docs/dentsplat-dental-demo.mp4"><strong>演示视频</strong></a> ·
  <a href="README.md"><strong>English</strong></a> ·
  <strong>中文</strong>
</p>

---

## 简介

**DentSplat** 将牙科 3D Gaussian Splatting（3DGS / 2DGS）重建结果与法线对齐 CBCT 贴面高斯打包为自描述二进制容器（`.dspk`），在浏览器中零安装实现 WebGL2 实时 EWA 渲染、单高斯数学属性检视与编辑、多方法同视角对照及可复算几何与压缩审计。

在线演示聚焦四个公开牙科病例——`Poseidon3D` 下颌（`case 000125`，默认加载 Brush `SH1`）与上颌牙弓（`case 000114`）、`ProsthoObjects3D` 备牙与种植扫描杆（`case 601`）以及 `DentVoxel v4` 标注 CBCT（`case 0095`），全部在统一坐标系与相机下评测。

## 主要功能

* **WebGL2 EWA 渲染器与 Gaussian Lab**：支持 RGB、真实协方差椭球（由 `Σ = R diag(σ²) Rᵀ` 构造的 `1σ / 2σ / 3σ` 曲面）、中心点云与编码重要性热力图，配合实时 SH 视角光泽开关与三轴剖切。
* **Gaussian Inspector 单高斯检视与实时编辑**：点击或按编号定位任意高斯即可读取 `μ`、`σ`、四元数、旋转矩阵 `R`、协方差 `Σ`、主轴特征值、可交互拖拽的 `1σ–3σ` 三维 PDF 等值面、屏幕投影及 `l=0..3` 球谐系数；支持实时修改并导出标准 3DGS `.ply`。
* **原生 FP32 PLY 与 DSPK 本地导入**：浏览器端直接解析 binary / ASCII `.ply` 或 `.dspk`，位置与协方差走未量化 FP32 着色器路径，高阶 SH3 在 GPU 实时计算并支持无损导出。
* **牙科多方法同相机对照（4-Way Compare）**：同一视角与坐标系下 2×2 同步对比 **gsplat 3DGS MCMC**、**gsplat 2DGS**、**Brush 3DGS** 与 **Surface Sampling** 四种表征。
* **训练曲线与检查点时间轴**：内置独立重训 Brush 流程的 7 个真实阶段（`25,000` 稀疏初始化至 `1k / 2k / 3k / 5k / 10k / 15k`，`25,581 → 28,694` splats），并与留出集（`105 train / 15 test`）训练曲线并列展示。
* **解剖感知压缩与牙科视图**：支持 CBCT `10×` 同字节（`322 KB`）Uniform / Anatomy-Aware 分屏对照、浏览器像素回读实时 PSNR/MAE、FDI 牙位图联动与解剖层透明度控制。

## 核心实验数据

所有量化指标与源文件 SHA-256 校验均记录于 [`public/assets/geometry_metrics.json`](public/assets/geometry_metrics.json)、[`public/assets/training_benchmark.json`](public/assets/training_benchmark.json) 与 [`public/assets/report.json`](public/assets/report.json)。

### 多方法同源重建对照（`Poseidon3D case 000125`）

| 方法 | 高斯数 | SH | 测试集 PSNR (dB) | SSIM | LPIPS | Cloud→Mesh Mean | P95 | F@0.5 mm (P / R) | 法线一致性 `\|n·n̂\|` |
| :--- | ---: | :---: | ---: | ---: | ---: | ---: | ---: | :---: | ---: |
| **Brush 3DGS** (15k) | 28,691 | SH1 | — | — | — | **0.168 mm** | **0.469 mm** | **95.9% / 94.7%** | 0.608 |
| **gsplat 3DGS MCMC** (15k) | 80,000 | SH0* | **38.54** | **0.9855** | **0.02245** | 0.370 mm | 1.544 mm | 79.2% / 76.5% | 0.672 |
| **gsplat 2DGS** (15k) | 24,198 | SH0* | 38.48 | 0.9842 | 0.02340 | 0.416 mm | 1.643 mm | 72.9% / 65.0% | **0.737** |
| **Surface Sampling** (0.35 mm, 基线) | 59,808 | SH0 | — | — | — | 0.0002 mm | 0.0004 mm | 100.0% / 99.97% | 0.388 |

> **实验协议说明：** 多视角训练监督采用真实扫描网格生成的 120 张 Blender PBR 渲染图（gsplat 3DGS / 2DGS 采用统一 `105 train / 15 test` 留出划分；Brush CLI 未输出验证日志）。Cloud→Mesh 采用精确点到三角形 BVH 距离；Mesh→Cloud 召回率基于 120k 面积加权确定性表面采样。各方法的高斯数量与 SH 阶数尚未统一（标 `*` 的网页导出包为 SH0；完整 SH3 牙科场景含 `l=0..3` 共 47 B/splat）。跨病例留出集渲染质量：`Poseidon3D 000114` 上颌达 `39.79 dB`（3DGS）/ `39.93 dB`（2DGS），`ProsthoObjects3D 601` 达 `40.10 dB`（3DGS）/ `40.14 dB`（2DGS）。训练与桌面渲染测速环境为 RTX 5070 Ti / WSL2 / Chromium。

### 压缩与时间轴摘要

* **CBCT 10× 同字节压缩（`DentVoxel case 0095`，11,100 splats / 322 KB）**：Uniform 剪枝全局 PSNR 为 `22.28 dB`；Anatomy-Aware 分配在全局 `19.75 dB` 的代价下，将下牙槽神经管（L4）重建从 `27.63 dB` 提升至 `35.84 dB`，并将 FDI 48–L4 间隙偏差由 `0.724 mm` 降至 `0.427 mm`。
* **IOS 3× 剪枝（`Poseidon3D case 000125 · Brush`）**：`28,691 → 9,564` splats（`278 KB`），浏览器像素回读 PSNR 为 `31.04 dB`（整帧）/ `26.37 dB`（掩膜内）。
* **Brush 独立检查点轨迹（`1k → 15k`）**：高斯数由 `25,581` 增至 `28,694`，Cloud→Mesh 均距由 `0.078 mm` 变为 `0.166 mm`，F@0.5 mm 由 `99.8/96.2%` 变为 `95.6/94.8%`，法线一致性由 `0.613` 变为 `0.606`。

## 本地运行

```bash
npm ci
npm run dev           # 启动开发服务 http://localhost:5177
npm run build         # 构建生产产物至 dist/
npm run verify:assets # 校验 DSPK 文件头与 SHA-256 哈希
npm run test:dspk     # DSPK 容器与标签一致性测试
npm run test:dspk:sh3 # SH1 + SH3 量化往返测试
npm run test:gaussian # 高斯协方差、PDF 与 PLY 往返回归测试
```

推送至 `main` 分支后，GitHub Pages 会通过 [`.github/workflows/deploy.yml`](.github/workflows/deploy.yml) 自动构建并发布到 `gh-pages`。

## 仓库结构

```text
src/engine/        DSPK 容器编解码、WebGL2 EWA 着色器、排序器、高斯数学与渲染引擎
src/ui/            牙科病例库、FDI 牙位图、Gaussian Inspector 与 3D PDF 可视化
src/data/          牙科场景配置、解剖层定义与四方法对照表
tools/             DSPK 打包器、剪枝工具、资产校验与回归测试套件
public/assets/     派生 DSPK 数据包、glTF 牙齿代理、预览缩略图与评测 JSON
docs/              矢量 Logo 资产与牙科 WebGL2 演示视频
```

## 数据来源与致谢

本公开仓库仅包含派生的 `.dspk` / `.glb` 展示资产与评测元数据，不含原始患者 NIfTI 体数据与原始扫描网格。

* **Poseidon3D**（`case 000125` 下颌与 `case 000114` 上颌，Kubik & Španěl，[Zenodo 15608906](https://zenodo.org/records/15608906)）— CC BY 4.0。
* **ProsthoObjects3D**（`case 601` 修复扫描杆与备牙，[Zenodo 18488594](https://zenodo.org/records/18488594)）— CC BY 4.0。
* **DentVoxel v4**（`case 0095`，[Figshare 31239889](https://figshare.com/articles/dataset/DentVoxel_a_fully_annotated_dental_CBCT_dataset_with_38_instance_anatomical_structures/31239889)）— CC BY 4.0。

项目自研代码与文档基于 [ISC License](LICENSE) 开源；第三方数据与依赖归属见 [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md)。

> *声明：本项目仅用于三维图形学与牙科计算成像学术研究及演示，不构成医疗器械或临床诊断依据。*
