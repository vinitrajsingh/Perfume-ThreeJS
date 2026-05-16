# AURÉLIE — 3D Fragrance Gallery

> Sculpted in scent.

A 3D web application built for the **3D Applications** module, University of Sussex (2025/26). Three original perfume bottles — *Obsidian*, *Blush*, *Verde* — rendered in the browser entirely with Three.js. No external models, no asset pipeline.

## Run

No build step. Open `index.html` over a static server.

```bash
# any of these will do
python -m http.server 8000
npx http-server -p 8000
```

Then visit <http://localhost:8000/>.

> Opening `index.html` directly via `file://` will fail — ES module imports need an `http(s)://` origin.

## Pages

| Page | Purpose |
| --- | --- |
| `index.html` | The gallery — 3D viewer with model selector, view toggles, lighting, and camera presets |
| `about.html` | Project description, the three models, statement of originality, references |
| `sitemap.html` | Full site map |
| `submission.html` | Submission metadata and declaration |

## Stack

- **Three.js r160** via CDN import map (no bundler)
- **GSAP 3** for camera transitions
- Plain HTML5 + CSS3 + ES modules
- Google Fonts: Cormorant Garamond + Inter

## 3D models

Every bottle is generated procedurally in JavaScript at runtime. There are no external model files, no exports, no asset folder.

- **Body & neck** — `THREE.LatheGeometry` revolved from a per-fragrance 2D profile of `Vector2` points
- **Cap** — `THREE.CylinderGeometry` sized to the top of the profile
- **Label** — open-ended `CylinderGeometry` wrapping the widest point of the body, textured with a `CanvasTexture` drawn at runtime so the wordmark stays crisp at any zoom

Materials use `MeshPhysicalMaterial` with `transmission`, `ior`, `thickness`, and `clearcoat` for the glass, and `metalness` + `clearcoat` for the caps. The scene's environment is generated from `RoomEnvironment` through `PMREMGenerator` so the reflective surfaces have something to pick up.

The three fragrances differ in profile shape, glass colour/transmission, cap material, and cap height — all defined as data in [`js/bottles.js`](js/bottles.js).

## Controls

- **Drag** to rotate · **scroll** to zoom · **right-drag** to pan (OrbitControls)
- **Fragrance** — switch between Obsidian / Blush / Verde
- **View** — wireframe toggle, auto-rotate toggle, "Open Cap" onClick animation
- **Light** — independently toggle ambient, key, and rim lights
- **Camera** — Front / Top / Side / Reset presets, GSAP-eased

## File structure

```
.
├── index.html
├── about.html
├── sitemap.html
├── submission.html
├── README.md
├── css/
│   └── style.css
└── js/
    ├── main.js          # scene, lights, controls, interactivity
    └── bottles.js       # procedural bottle geometry
```

## Declaration of originality

The brand, copy, layout, CSS, JavaScript, and 3D scene composition are original to this submission. Third-party libraries are used under their open-source licences and credited on the About page. No assets from the laboratory brand exercises were carried over.

## Licence

Submitted as coursework. Not licensed for redistribution.
