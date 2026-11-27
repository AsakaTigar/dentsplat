# Third-Party Notices

DentSplat's project-authored code and documentation are licensed under the ISC License in [LICENSE](LICENSE), matching the repository's `license: "ISC"` package metadata. That license does not relicense third-party software, datasets, scene assets, names, or trademarks. Those components retain the terms identified below.

## Model and dataset assets

The curated model assets in this repository are **derived, quantized, and modified for browser display**. Depending on the source, modifications include case selection, mesh decimation, surface extraction, synthetic material rendering, 3DGS/2DGS training, coordinate alignment, FDI or layer-label transfer, pruning, spherical-harmonic quantization, DSPK packing, and GLB proxy generation. They are browser-display derivatives, not raw source datasets or diagnostic ground truth.

**Source datasets are retained locally.** Raw training data, NIfTI, large FP32 PLY training dumps, Blender renders, checkpoints, and Teeth3DS+ derivatives are not distributed. A small curated PLY demo sample may remain for the local-import feature; it is a derived browser sample rather than a raw training dump.

### Poseidon3D

- **Creators:** Tibor Kubik and Michal Spanel.
- **Work:** *Poseidon3D Dataset from Paper Addressing Challenging Teeth Segmentation Cases in 3D Dental Surface Orthodontic Scans*.
- **Source:** [Zenodo record 15608906](https://zenodo.org/records/15608906).
- **Related paper:** [Addressing Challenging Teeth Segmentation Cases in 3D Dental Surface Orthodontic Scans](https://doi.org/10.3390/bioengineering11101014).
- **License:** [Creative Commons Attribution 4.0 International (CC BY 4.0)](https://creativecommons.org/licenses/by/4.0/).
- **Use and changes:** Selected intraoral scan cases, including maxillary and mandible scenes, were decimated or surface-sampled, rendered with synthetic materials, trained with Brush or gsplat, aligned to the viewer frame, pruned, quantized, and packed as DSPK/GLB browser assets. FDI labels were transferred from same-source references where available. The source STL files and raw scan data are not included.

### ProsthoObjects3D

- **Creator:** Lari Mohammad (annotator).
- **Work:** *ProsthoObjects3D: Three dimensional STL dental dataset of prosthetic objects*.
- **Source:** [Zenodo record 18488594](https://zenodo.org/records/18488594); DOI [10.5281/zenodo.18488594](https://doi.org/10.5281/zenodo.18488594).
- **License:** [Creative Commons Attribution 4.0 International (CC BY 4.0)](https://creativecommons.org/licenses/by/4.0/).
- **Use and changes:** Selected prosthetic scans, including case 601 and a legacy prepared-tooth export, were decimated, rendered with synthetic materials, trained with gsplat for 15,000 steps, aligned, pruned, quantized, and packed as DSPK/GLB browser assets. The case-601 full SH3 web packet retains the top 74,000 Gaussians by opacity from an 80,000-Gaussian training cap. Its SH2/3 coefficients use signed 4-bit quantization. Published scans without semantic sidecars remain unlabelled; no tooth identifiers were invented. Raw STL files and annotation archives are not included.

### DentVoxel

- **Creators:** You Zhou, Yan Xu, and Mihai-Adrian Tarce.
- **Work:** *DentVoxel: a fully annotated dental CBCT dataset with 38 instance anatomical structures*, version 4.
- **Source:** [Figshare record 31239889](https://figshare.com/articles/dataset/DentVoxel_a_fully_annotated_dental_CBCT_dataset_with_38_instance_anatomical_structures/31239889); DOI [10.6084/m9.figshare.31239889.v4](https://doi.org/10.6084/m9.figshare.31239889.v4).
- **License:** [Creative Commons Attribution 4.0 International (CC BY 4.0)](https://creativecommons.org/licenses/by/4.0/).
- **Use and changes:** Selected CBCT cases, including cases 0001, 0069, and 0095, were converted to anatomical surfaces and oriented surfel Gaussians. FDI and anatomical-layer information was mapped where available, and the resulting geometry was pruned, quantized, layer-colored, and packed as DSPK/GLB browser assets. Equal-byte 10× uniform and anatomy-aware derivatives were generated for compression comparison. Raw NIfTI volumes, label volumes, and the source dataset archive are not included.

### NeRF Synthetic

- **Authors:** Ben Mildenhall, Pratul P. Srinivasan, Matthew Tancik, Jonathan T. Barron, Ravi Ramamoorthi, and Ren Ng.
- **Work:** *NeRF: Representing Scenes as Neural Radiance Fields for View Synthesis*, ECCV 2020.
- **Project and paper:** [NeRF project page](https://www.matthewtancik.com/nerf); [arXiv:2003.08934](https://arxiv.org/abs/2003.08934).
- **Data release:** [NeRF Synthetic data](https://drive.google.com/drive/folders/1cK3UDIJqKAAm7zyrxRYVFJ0BRMgrwhh4).
- **Terms:** Scene assets remain under their published Creative Commons terms. The bundled `nerf_synthetic/README.txt` attributes Materials to elbrujodelatribu ([BlendSwap 10120](https://www.blendswap.com/blend/10120), **CC0 1.0**), Lego to Heinzelnisse ([BlendSwap 11490](https://www.blendswap.com/blend/11490), **CC BY-NC**), and Ficus to Herberhold ([BlendSwap 23125](https://www.blendswap.com/blend/23125), **CC0 1.0**). DentSplat does not relicense them. The Lego source is noncommercial; no commercial-use grant is implied.
- **Use and changes:** Specular Materials, Lego Technic, and Ficus source views were used for Gaussian training/export. The resulting clouds were aligned, quantized with SH3 packing, pruned, and converted to DSPK browser packets. Original rendered image sets and training checkpoints are not included.

### Mip-NeRF 360

- **Authors:** Jonathan T. Barron, Ben Mildenhall, Dor Verbin, Pratul P. Srinivasan, and Peter Hedman.
- **Work:** *Mip-NeRF 360: Unbounded Anti-Aliased Neural Radiance Fields*, CVPR 2022.
- **Project and paper:** [Mip-NeRF 360 project page](https://jonbarron.info/mipnerf360/); [arXiv:2111.12077](https://arxiv.org/abs/2111.12077).
- **Terms:** The official project page does not state a dataset-wide license. Public Bonsai-derived splat distributions commonly identify the scene as [Creative Commons Attribution 4.0](https://creativecommons.org/licenses/by/4.0/); this project distributes its own trained and quantized derivative with attribution and does not claim a new license grant from the dataset authors. Confirm scene-specific terms before further redistribution.
- **Use and changes:** Bonsai source views were used for Gaussian training/export. The resulting cloud was aligned, quantized with SH3 packing, pruned, and converted to a DSPK browser packet. Original images, depths, and checkpoints are not included.

## Third-party software

Software versions are resolved by `package.json` and `package-lock.json`. Transitive dependencies retain their own licenses.

### gsplat

- **Project:** gsplat 1.6.0, Nerfstudio Team.
- **Copyright:** Copyright 2025 Nerfstudio Team.
- **License:** [Apache License 2.0](https://www.apache.org/licenses/LICENSE-2.0).
- **Upstream:** [nerfstudio-project/gsplat](https://github.com/nerfstudio-project/gsplat).
- **Use:** Offline 3DGS and 2DGS training and export. If gsplat source or a derivative is redistributed, include the Apache-2.0 license and preserve applicable copyright and NOTICE attributions. The [upstream license text](https://raw.githubusercontent.com/nerfstudio-project/gsplat/main/LICENSE) contains the complete terms.

### Three.js

- **Version:** 0.187.x.
- **Copyright:** Copyright © 2010-2026 three.js authors.
- **License:** MIT; see the MIT text below.
- **Upstream:** [three.js](https://github.com/mrdoob/three.js).
- **Use:** Browser rendering, camera controls, geometry, and GPU resources.

### React and React DOM

- **Version:** 19.3.x.
- **Copyright:** Copyright (c) Meta Platforms, Inc. and affiliates.
- **License:** MIT; see the MIT text below.
- **Upstream:** [react](https://github.com/facebook/react) and [react-dom](https://github.com/facebook/react/tree/main/packages/react-dom).
- **Use:** Browser user interface.

### Vite

- **Version:** 8.3.x.
- **Copyright:** Copyright (c) 2019-present, VoidZero Inc. and Vite contributors.
- **License:** MIT; see the MIT text below.
- **Upstream:** [vite](https://github.com/vitejs/vite).
- **Use:** Development server and static-site build. Vite's published artifact also contains dependencies under BSD-2-Clause, CC0-1.0, ISC, and MIT; their upstream notices remain applicable.

## MIT License text

The following MIT terms apply to the Three.js, React/React DOM, and Vite notices above. Each component's copyright notice is listed in its entry.

```text
The MIT License

Copyright (c) 2010-2026 three.js authors
Copyright (c) Meta Platforms, Inc. and affiliates.
Copyright (c) 2019-present, VoidZero Inc. and Vite contributors

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```

## Redistribution notes

- Keep this notice, the project LICENSE, source citations, license links, and change indications with redistributed code or assets.
- CC BY assets require attribution, a license link, and an indication of changes; do not imply that the source authors endorse DentSplat.
- Teeth3DS+ and other restricted research derivatives must remain local and must not be added to the public repository or demo.
- Ignore rules prevent accidental addition of new raw payloads, but they do not remove or untrack files that are already tracked.
