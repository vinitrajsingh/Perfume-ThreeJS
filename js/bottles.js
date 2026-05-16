import * as THREE from "three";

const SERIF = '"Cormorant Garamond", "EB Garamond", Garamond, "Times New Roman", serif';
const SANS  = '"Inter", system-ui, -apple-system, sans-serif';

function getFontPx(ctxFont) {
  const m = ctxFont.match(/(\d+)px/);
  return m ? parseInt(m[1], 10) : 100;
}

function measureSpaced(ctx, text, spacingRatio) {
  const spacing = getFontPx(ctx.font) * spacingRatio;
  const chars = text.split("");
  const w = chars.reduce((s, c) => s + ctx.measureText(c).width, 0);
  return w + spacing * Math.max(0, chars.length - 1);
}

function drawSpacedText(ctx, text, x, y, spacingRatio) {
  const spacing = getFontPx(ctx.font) * spacingRatio;
  const chars = text.split("");
  const widths = chars.map((c) => ctx.measureText(c).width);
  const total = widths.reduce((a, b) => a + b, 0) + spacing * Math.max(0, chars.length - 1);
  let cx = x - total / 2;
  for (let i = 0; i < chars.length; i++) {
    ctx.fillText(chars[i], cx + widths[i] / 2, y);
    cx += widths[i] + spacing;
  }
}

// `wordmarkWeight` is an optical-correction lever: long/dense words
// (e.g. OBSIDIAN) read visually heavier than shorter ones (BLUSH/VERDE)
// at the same nominal Cormorant Garamond weight. Drop OBSIDIAN to 400
// to normalise perceived weight across the collection.
function makeLabelTexture({ name, planeW, planeH, bg, ink, accent, borderInk, baseH = 2200, wordmarkWeight = 500 }) {
  const aspect = planeW / planeH;
  const h = baseH;
  const w = Math.round(h * aspect);

  const c = document.createElement("canvas");
  c.width = w; c.height = h;
  const ctx = c.getContext("2d");

  if (bg) { ctx.fillStyle = bg; ctx.fillRect(0, 0, w, h); }
  else { ctx.clearRect(0, 0, w, h); }

  const pad = Math.round(h * 0.035);
  ctx.strokeStyle = borderInk || ink;
  ctx.lineWidth = 3;
  ctx.strokeRect(pad, pad, w - 2 * pad, h - 2 * pad);

  ctx.fillStyle = ink;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";

  // Small mark
  ctx.font = `300 ${Math.round(h * 0.029)}px ${SANS}`;
  drawSpacedText(ctx, "AURÉLIE", w / 2, h * 0.11, 0.45);

  ctx.beginPath();
  ctx.strokeStyle = accent || ink;
  ctx.lineWidth = 2.5;
  ctx.moveTo(w * 0.34, h * 0.158);
  ctx.lineTo(w * 0.66, h * 0.158);
  ctx.stroke();

  ctx.fillStyle = ink;
  const targetWidth = w * 0.78;
  const SPACING = 0.42;
  let fontSize = Math.round(h * 0.17);
  ctx.font = `${wordmarkWeight} ${fontSize}px ${SERIF}`;
  const measured = measureSpaced(ctx, name, SPACING);
  if (measured > targetWidth) {
    fontSize = Math.floor(fontSize * (targetWidth / measured));
    ctx.font = `${wordmarkWeight} ${fontSize}px ${SERIF}`;
  }
  drawSpacedText(ctx, name, w / 2, h / 2, SPACING);

  ctx.beginPath();
  ctx.strokeStyle = accent || ink;
  ctx.lineWidth = 2.5;
  ctx.moveTo(w * 0.34, h - h * 0.17);
  ctx.lineTo(w * 0.66, h - h * 0.17);
  ctx.stroke();

  ctx.font = `300 ${Math.round(h * 0.023)}px ${SANS}`;
  drawSpacedText(ctx, "EAU DE PARFUM", w / 2, h - h * 0.13, 0.32);
  ctx.font = `300 ${Math.round(h * 0.019)}px ${SANS}`;
  drawSpacedText(ctx, "50 ML  ·  1.7 FL OZ", w / 2, h - h * 0.088, 0.28);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 16;
  return tex;
}

function makeNoiseTexture(intensity = 0.12, scale = 256, repeat = 3) {
  const c = document.createElement("canvas");
  c.width = c.height = scale;
  const ctx = c.getContext("2d");
  const img = ctx.createImageData(scale, scale);
  for (let i = 0; i < img.data.length; i += 4) {
    const v = 132 + (Math.random() - 0.5) * 255 * intensity;
    img.data[i] = img.data[i + 1] = img.data[i + 2] = v;
    img.data[i + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeat, repeat);
  return tex;
}

function roundedRectShape(w, d, r) {
  const s = new THREE.Shape();
  const x = -w / 2, y = -d / 2;
  s.moveTo(x + r, y);
  s.lineTo(x + w - r, y);
  s.quadraticCurveTo(x + w, y, x + w, y + r);
  s.lineTo(x + w, y + d - r);
  s.quadraticCurveTo(x + w, y + d, x + w - r, y + d);
  s.lineTo(x + r, y + d);
  s.quadraticCurveTo(x, y + d, x, y + d - r);
  s.lineTo(x, y + r);
  s.quadraticCurveTo(x, y, x + r, y);
  return s;
}

function latheFromProfile(profile, segments = 128) {
  const pts = profile.map(([x, y]) => new THREE.Vector2(x, y));
  const g = new THREE.LatheGeometry(pts, segments);
  g.computeVertexNormals();
  return g;
}

// `ringSubdiv` interpolates extra rings between profile points so the
// final wireframe is much denser than the underlying lathe (Coke-can
// reference look) without changing the solid silhouette.
function cleanLatheWire(profile, radialSegments = 128, meridianStride = 4, ringSubdiv = 3) {
  const expanded = [];
  for (let i = 0; i < profile.length; i++) {
    expanded.push(profile[i]);
    if (i < profile.length - 1 && ringSubdiv > 1) {
      const [r1, y1] = profile[i];
      const [r2, y2] = profile[i + 1];
      for (let s = 1; s < ringSubdiv; s++) {
        const t = s / ringSubdiv;
        expanded.push([r1 + (r2 - r1) * t, y1 + (y2 - y1) * t]);
      }
    }
  }

  const pos = [];

  for (let i = 0; i < expanded.length; i++) {
    const [r, y] = expanded[i];
    if (r < 0.002) continue;
    for (let s = 0; s < radialSegments; s++) {
      const a1 = (s / radialSegments) * Math.PI * 2;
      const a2 = ((s + 1) / radialSegments) * Math.PI * 2;
      pos.push(Math.cos(a1) * r, y, Math.sin(a1) * r);
      pos.push(Math.cos(a2) * r, y, Math.sin(a2) * r);
    }
  }

  for (let s = 0; s < radialSegments; s += meridianStride) {
    const a = (s / radialSegments) * Math.PI * 2;
    const cx = Math.cos(a), cz = Math.sin(a);
    for (let i = 0; i < expanded.length - 1; i++) {
      const [r1, y1] = expanded[i];
      const [r2, y2] = expanded[i + 1];
      pos.push(cx * r1, y1, cz * r1);
      pos.push(cx * r2, y2, cz * r2);
    }
  }

  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  return g;
}

// Walk the shape's perimeter by arc length, placing `count` points
// evenly. THREE.Shape.getPoints() clusters samples on the curved
// segments (LineCurves only return 2 endpoints), so it can't be used
// directly for evenly-distributed verticals.
function evenPerimeterPoints(shape, count) {
  const totalLen = shape.curves.reduce((s, c) => s + c.getLength(), 0);
  if (totalLen === 0 || count <= 0) return [];
  const step = totalLen / count;
  const result = [];
  let elapsed = 0;
  let nextDist = step * 0.5; // start at half-step so verticals are centred
  for (const curve of shape.curves) {
    const curveLen = curve.getLength();
    while (nextDist < elapsed + curveLen && result.length < count) {
      const t = curveLen > 0 ? (nextDist - elapsed) / curveLen : 0;
      result.push(curve.getPoint(t));
      nextDist += step;
    }
    elapsed += curveLen;
  }
  return result;
}

function cleanExtrudeWire(shape, height, { rings = 6, samples = 96, verticals = 12 } = {}) {
  // Ring outline uses dense sampling so the curve looks smooth.
  const ringPts = shape.getPoints(samples);
  // Verticals use perimeter-even sampling so they're spaced regularly
  // around the bottle, including on the long flat sides.
  const vertPts = evenPerimeterPoints(shape, verticals);
  const pos = [];

  for (let r = 0; r <= rings; r++) {
    const y = (r / rings) * height;
    for (let i = 0; i < ringPts.length; i++) {
      const a = ringPts[i];
      const b = ringPts[(i + 1) % ringPts.length];
      pos.push(a.x, y, a.y);
      pos.push(b.x, y, b.y);
    }
  }

  for (const p of vertPts) {
    pos.push(p.x, 0,      p.y);
    pos.push(p.x, height, p.y);
  }

  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  return g;
}

function part(name, mesh, opts = {}) {
  const g = new THREE.Group();
  g.name = name;
  mesh.name = `${name}-solid`;
  mesh.castShadow = opts.castShadow !== false;
  mesh.receiveShadow = !!opts.receiveShadow;
  g.add(mesh);

  if (opts.noWire) return g;

  const wireGeom = opts.wireGeom ?? new THREE.EdgesGeometry(mesh.geometry, opts.edgeAngle ?? 22);
  const wireMat = new THREE.LineBasicMaterial({
    color: opts.wireColor ?? 0x2a2620,
    transparent: true,
    opacity: opts.wireOpacity ?? 0.65,
    toneMapped: false,
  });
  const wire = new THREE.LineSegments(wireGeom, wireMat);
  wire.name = `${name}-wire`;
  wire.visible = false;
  g.add(wire);

  return g;
}

function curvedLabel(radius, height, arc, texture, emissive = 0.22) {
  const geom = new THREE.CylinderGeometry(
    radius, radius, height,
    128, 1, true,
    Math.PI / 2 - arc / 2, arc,
  );
  const mat = new THREE.MeshStandardMaterial({
    map: texture,
    emissive: 0xffffff,
    emissiveMap: texture,
    emissiveIntensity: emissive,
    roughness: 0.5,
    metalness: 0.05,
    transparent: true,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  return new THREE.Mesh(geom, mat);
}

function flatLabel(w, h, texture, emissive = 0.2) {
  const geom = new THREE.PlaneGeometry(w, h);
  // Match curvedLabel material exactly so projection is the only
  // remaining difference, not the surface response.
  const mat = new THREE.MeshStandardMaterial({
    map: texture,
    emissive: 0xffffff,
    emissiveMap: texture,
    emissiveIntensity: emissive,
    roughness: 0.5,
    metalness: 0.05,
    transparent: true,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  return new THREE.Mesh(geom, mat);
}

function buildObsidian() {
  const W = 1.05, D = 0.52, H = 2.45, R = 0.05;
  const noise = makeNoiseTexture(0.09, 256, 4);

  const bodyShape = roundedRectShape(W, D, R);
  const bodyGeom = new THREE.ExtrudeGeometry(bodyShape, {
    depth: H,
    bevelEnabled: true,
    bevelThickness: 0.08,
    bevelSize: 0.06,
    bevelSegments: 10,
    steps: 1,
    curveSegments: 16,
  });
  bodyGeom.rotateX(-Math.PI / 2);
  bodyGeom.computeVertexNormals();

  const bodyMat = new THREE.MeshPhysicalMaterial({
    color: 0x3a2818,
    transmission: 0.88,
    ior: 1.5,
    thickness: 1.4,
    roughness: 0.04,
    roughnessMap: noise,
    metalness: 0,
    clearcoat: 1,
    clearcoatRoughness: 0.025,
    attenuationColor: 0xc88a4a,
    attenuationDistance: 2.2,
    transparent: true,
    side: THREE.DoubleSide,
    envMapIntensity: 1.6,
  });
  const body = new THREE.Mesh(bodyGeom, bodyMat);

  const liquidShape = roundedRectShape(W - 0.16, D - 0.16, R);
  const liquidH = H * 0.66;
  const liquidGeom = new THREE.ExtrudeGeometry(liquidShape, {
    depth: liquidH,
    bevelEnabled: true,
    bevelThickness: 0.04,
    bevelSize: 0.03,
    bevelSegments: 5,
  });
  liquidGeom.rotateX(-Math.PI / 2);
  const liquidMat = new THREE.MeshPhysicalMaterial({
    color: 0xb46228,
    transmission: 0.72,
    ior: 1.36,
    thickness: 0.8,
    roughness: 0.03,
    metalness: 0,
    attenuationColor: 0x8c4a16,
    attenuationDistance: 1.4,
    transparent: true,
    side: THREE.DoubleSide,
    envMapIntensity: 1.4,
  });
  const liquid = new THREE.Mesh(liquidGeom, liquidMat);

  const capW = W * 0.92, capD = D * 0.92, capH = 0.32;
  const capShape = roundedRectShape(capW, capD, 0.04);
  const capGeom = new THREE.ExtrudeGeometry(capShape, {
    depth: capH,
    bevelEnabled: true,
    bevelThickness: 0.03,
    bevelSize: 0.025,
    bevelSegments: 6,
    curveSegments: 12,
  });
  capGeom.rotateX(-Math.PI / 2);
  const capMat = new THREE.MeshPhysicalMaterial({
    color: 0x1c1a17,
    metalness: 0.14,
    roughness: 0.76,
    roughnessMap: makeNoiseTexture(0.22, 256, 6),
    clearcoat: 0.2,
    clearcoatRoughness: 0.55,
    sheen: 0.5,
    sheenColor: 0x2a2a2a,
  });
  const cap = new THREE.Mesh(capGeom, capMat);

  // Proportions tuned to match the visual text density of the curved
  // BLUSH/VERDE labels: narrower and slightly taller so the flat
  // projection produces the same apparent stroke weight. Emissive is
  // also dialled back so OBSIDIAN's wordmark doesn't read brighter
  // than the others.
  const planeW = W * 0.62, planeH = H * 0.62;
  const labelTex = makeLabelTexture({
    name: "OBSIDIAN",
    planeW, planeH,
    wordmarkWeight: 300,
    bg: "#120c08",
    ink: "#f8edc8",
    accent: "#e7be7c",
    borderInk: "#f0dca0",
  });
  const label = flatLabel(planeW, planeH, labelTex, 0.2);
  label.position.set(0, H * 0.46, D / 2 + 0.08);
  label.renderOrder = 2;

  // Wire color matches the dark smoked-glass body itself (not a
  // contrasting accent) so the wireframe reads as the same material.
  const wireOpts = { wireColor: 0x5c3a1f, wireOpacity: 0.85 };

  const root = new THREE.Group();
  root.add(part("body", body, {
    receiveShadow: true,
    wireGeom: cleanExtrudeWire(bodyShape, H, { rings: 60, samples: 256, verticals: 80 }),
    ...wireOpts,
  }));
  const liquidGroup = part("liquid", liquid, {
    wireGeom: cleanExtrudeWire(liquidShape, liquidH, { rings: 28, samples: 192, verticals: 56 }),
    wireColor: 0x5c3a1f,
    wireOpacity: 0.55,
  });
  liquidGroup.position.y = 0.2;
  root.add(liquidGroup);

  const capGroup = part("cap", cap, {
    wireGeom: cleanExtrudeWire(capShape, capH, { rings: 12, samples: 192, verticals: 40 }),
    ...wireOpts,
  });
  capGroup.position.y = H + 0.05;
  root.add(capGroup);
  root.add(part("label", label, { noWire: true, castShadow: false }));

  root.position.y = -1.05;
  return root;
}

function buildBlush() {
  const noise = makeNoiseTexture(0.14, 256, 4);

  const bodyProfile = [
    [0.00, 0.00],
    [0.42, 0.00],
    [0.54, 0.03],
    [0.62, 0.09],
    [0.65, 0.16],
    [0.66, 0.24],
    [0.66, 0.40],
    [0.66, 0.65],
    [0.66, 0.90],
    [0.66, 1.10],
    [0.65, 1.22],
    [0.62, 1.34],
    [0.55, 1.46],
    [0.45, 1.56],
    [0.34, 1.65],
    [0.25, 1.74],
    [0.21, 1.82],
    [0.19, 1.92],
    [0.19, 2.04],
    [0.19, 2.12],
  ];
  const bodyGeom = latheFromProfile(bodyProfile, 128);
  const bodyMat = new THREE.MeshPhysicalMaterial({
    color: 0xf5d4d0,
    transmission: 0.65,
    ior: 1.5,
    thickness: 1.4,
    roughness: 0.3,         // frosted satin
    roughnessMap: noise,
    metalness: 0,
    clearcoat: 0.9,
    clearcoatRoughness: 0.1,
    attenuationColor: 0xe89fa0,
    attenuationDistance: 1.8,
    transparent: true,
    side: THREE.DoubleSide,
    envMapIntensity: 1.15,
  });
  const body = new THREE.Mesh(bodyGeom, bodyMat);

  const liquidProfile = [
    [0.00, 0.20],
    [0.36, 0.20],
    [0.50, 0.24],
    [0.58, 0.30],
    [0.61, 0.38],
    [0.62, 0.50],
    [0.62, 0.80],
    [0.62, 1.05],
    [0.60, 1.18],
    [0.55, 1.30],
    [0.45, 1.42],
    [0.32, 1.52],
    [0.18, 1.60],
    [0.08, 1.62],
    [0.00, 1.62],
  ];
  const liquidGeom = latheFromProfile(liquidProfile, 96);
  const liquidMat = new THREE.MeshPhysicalMaterial({
    color: 0xf7c4bd,
    transmission: 0.88,
    ior: 1.34,
    thickness: 0.45,
    roughness: 0.05,
    metalness: 0,
    transparent: true,
    side: THREE.DoubleSide,
    envMapIntensity: 1.3,
  });
  const liquid = new THREE.Mesh(liquidGeom, liquidMat);

  const capProfile = [
    [0.00, 0.00],
    [0.30, 0.00],
    [0.32, 0.02],
    [0.32, 0.08],
    [0.32, 0.22],
    [0.32, 0.34],
    [0.31, 0.38],
    [0.29, 0.42],
    [0.25, 0.46],
    [0.18, 0.49],
    [0.10, 0.51],
    [0.04, 0.515],
    [0.00, 0.515],
  ];
  const capGeom = latheFromProfile(capProfile, 96);
  const capMat = new THREE.MeshPhysicalMaterial({
    color: 0xd9a48a,
    metalness: 1.0,
    roughness: 0.32,
    roughnessMap: makeNoiseTexture(0.18, 256, 5),
    clearcoat: 0.65,
    clearcoatRoughness: 0.2,
    envMapIntensity: 1.5,
  });
  const cap = new THREE.Mesh(capGeom, capMat);

  const labelRadius = 0.667, labelHeight = 0.95, labelArc = 1.05;
  const labelTex = makeLabelTexture({
    name: "BLUSH",
    planeW: labelRadius * labelArc,
    planeH: labelHeight,
    bg: "#f4dad6",
    ink: "#6a2f30",
    accent: "#b6736b",
  });
  const label = curvedLabel(labelRadius, labelHeight, labelArc, labelTex, 0.18);
  label.position.y = 0.72;

  // Wire color matched to the bottle's frosted-rose identity.
  const wireOpts = { wireColor: 0xc88080, wireOpacity: 0.7 };

  const root = new THREE.Group();
  root.add(part("body", body, {
    receiveShadow: true,
    wireGeom: cleanLatheWire(bodyProfile, 128, 4, 4),
    ...wireOpts,
  }));
  root.add(part("liquid", liquid, {
    wireGeom: cleanLatheWire(liquidProfile, 96, 6, 3),
    wireColor: 0xc88080,
    wireOpacity: 0.4,
  }));
  const capGroup = part("cap", cap, {
    wireGeom: cleanLatheWire(capProfile, 96, 4, 3),
    ...wireOpts,
  });
  capGroup.position.y = 2.12;
  root.add(capGroup);
  root.add(part("label", label, { noWire: true, castShadow: false }));

  root.position.y = -1.05;
  return root;
}

function buildVerde() {
  const noise = makeNoiseTexture(0.1, 256, 4);

  const bodyProfile = [
    [0.00, 0.00],
    [0.56, 0.00],
    [0.56, 0.04],
    [0.54, 0.08],
    [0.50, 0.12],
    [0.47, 0.18],
    [0.46, 0.26],
    [0.46, 0.40],
    [0.46, 0.65],
    [0.46, 0.90],
    [0.46, 1.10],
    [0.46, 1.30],
    [0.46, 1.42],
    [0.45, 1.46],
    [0.40, 1.52],
    [0.30, 1.60],
    [0.22, 1.68],
    [0.17, 1.76],
    [0.15, 1.85],
    [0.14, 1.96],
    [0.14, 2.10],
  ];
  const bodyGeom = latheFromProfile(bodyProfile, 128);
  const bodyMat = new THREE.MeshPhysicalMaterial({
    color: 0x2a5d44,
    transmission: 0.75,
    ior: 1.5,
    thickness: 1.5,
    roughness: 0.06,
    roughnessMap: noise,
    metalness: 0,
    clearcoat: 1,
    clearcoatRoughness: 0.04,
    attenuationColor: 0x1f4d36,
    attenuationDistance: 1.4,
    transparent: true,
    side: THREE.DoubleSide,
    envMapIntensity: 1.35,
  });
  const body = new THREE.Mesh(bodyGeom, bodyMat);

  const liquidProfile = [
    [0.00, 0.22],
    [0.48, 0.22],
    [0.46, 0.28],
    [0.43, 0.36],
    [0.43, 0.55],
    [0.43, 0.85],
    [0.43, 1.15],
    [0.43, 1.30],
    [0.42, 1.38],
    [0.36, 1.46],
    [0.26, 1.55],
    [0.16, 1.65],
    [0.08, 1.70],
    [0.00, 1.70],
  ];
  const liquidGeom = latheFromProfile(liquidProfile, 96);
  const liquidMat = new THREE.MeshPhysicalMaterial({
    color: 0xbcd7a3,
    transmission: 0.9,
    ior: 1.34,
    thickness: 0.45,
    roughness: 0.04,
    metalness: 0,
    transparent: true,
    side: THREE.DoubleSide,
    envMapIntensity: 1.25,
  });
  const liquid = new THREE.Mesh(liquidGeom, liquidMat);

  const capProfile = [
    [0.00, 0.00],
    [0.18, 0.00],
    [0.19, 0.02],
    [0.19, 0.10],
    [0.19, 0.22],
    [0.19, 0.36],
    [0.19, 0.42],
    [0.185, 0.46],
    [0.16, 0.49],
    [0.11, 0.515],
    [0.05, 0.522],
    [0.00, 0.522],
  ];
  const capGeom = latheFromProfile(capProfile, 96);
  const capMat = new THREE.MeshPhysicalMaterial({
    color: 0xc6a352,
    metalness: 1.0,
    roughness: 0.46,
    roughnessMap: makeNoiseTexture(0.22, 256, 7),
    clearcoat: 0.45,
    clearcoatRoughness: 0.3,
    envMapIntensity: 1.55,
  });
  const cap = new THREE.Mesh(capGeom, capMat);

  const labelRadius = 0.465, labelHeight = 0.95, labelArc = 1.1;
  const labelTex = makeLabelTexture({
    name: "VERDE",
    planeW: labelRadius * labelArc,
    planeH: labelHeight,
    bg: "#f1e7d2",
    ink: "#173127",
    accent: "#8e7430",
  });
  const label = curvedLabel(labelRadius, labelHeight, labelArc, labelTex, 0.18);
  label.position.y = 0.82;

  // Wire color matched to VERDE's emerald identity.
  const wireOpts = { wireColor: 0x3d7855, wireOpacity: 0.75 };

  const root = new THREE.Group();
  root.add(part("body", body, {
    receiveShadow: true,
    wireGeom: cleanLatheWire(bodyProfile, 128, 4, 4),
    ...wireOpts,
  }));
  root.add(part("liquid", liquid, {
    wireGeom: cleanLatheWire(liquidProfile, 96, 6, 3),
    wireColor: 0x3d7855,
    wireOpacity: 0.4,
  }));
  const capGroup = part("cap", cap, {
    wireGeom: cleanLatheWire(capProfile, 96, 4, 3),
    ...wireOpts,
  });
  capGroup.position.y = 2.10;
  capGroup.rotation.z = 0.035;
  root.add(capGroup);
  root.add(part("label", label, { noWire: true, castShadow: false }));

  root.position.y = -1.05;
  return root;
}


const BUILDERS = {
  obsidian: buildObsidian,
  blush:    buildBlush,
  verde:    buildVerde,
};

export function buildBottle(id) {
  const fn = BUILDERS[id];
  if (!fn) throw new Error(`Unknown bottle id: ${id}`);
  const g = fn();
  g.name = `bottle-${id}`;
  return g;
}
