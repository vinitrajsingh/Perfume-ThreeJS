import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";
import { RectAreaLightUniformsLib } from "three/addons/lights/RectAreaLightUniformsLib.js";
import { buildBottle } from "./bottles.js?v=18";

RectAreaLightUniformsLib.init();

// Camera presets are per-model. BLUSH and VERDE have their labels on
// what was geometrically the "side" so the Front/Side buttons are
// swapped relative to OBSIDIAN. The `front` preset is also used as the
// initial camera position whenever that model becomes active.
const FRONT_Z = { x: 0,   y: 0.6, z: 7.6  };
const SIDE_X  = { x: 7.4, y: 0.7, z: 0    };
const TOP     = { x: 0,   y: 7.2, z: 0.15 };

const MODELS = {
  obsidian: {
    name: "Obsidian",
    index: "01",
    desc: "Architectural smoked glass - vetiver, smoked oud, leather.",
    cameras: { front: FRONT_Z, side: SIDE_X,  top: TOP, reset: FRONT_Z },
  },
  blush: {
    name: "Blush",
    index: "02",
    desc: "Frosted satin pink - damask rose, lychee, suede musk.",
    cameras: { front: SIDE_X,  side: FRONT_Z, top: TOP, reset: SIDE_X },
  },
  verde: {
    name: "Verde",
    index: "03",
    desc: "Apothecary emerald - fig leaf, vetiver, cedarwood.",
    cameras: { front: SIDE_X,  side: FRONT_Z, top: TOP, reset: SIDE_X },
  },
};

const state = {
  current: "obsidian",
  wireframe: false,
  autoRotate: false,
  ambient: false,
  key: false,
  rim: false,
  animating: false,
};

const host = document.getElementById("canvas-host");
const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.08;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
host.appendChild(renderer.domElement);

const scene = new THREE.Scene();
scene.background = null;

const pmrem = new THREE.PMREMGenerator(renderer);
scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.035).texture;

const camera = new THREE.PerspectiveCamera(30, 1, 0.1, 100);
const initialCam = MODELS[state.current].cameras.front;
camera.position.set(initialCam.x, initialCam.y, initialCam.z);

const controls = new OrbitControls(camera, renderer.domElement);
controls.enableDamping = true;
controls.dampingFactor = 0.08;
controls.minDistance = 3.5;
controls.maxDistance = 13;
controls.target.set(0, 0.15, 0);

const ambientGroup = new THREE.Group();
const ambient = new THREE.AmbientLight(0xfff0d8, 0.55);
const hemi = new THREE.HemisphereLight(0xfff0d8, 0x2a2620, 0.45);
ambientGroup.add(ambient, hemi);

ambientGroup.visible = state.ambient;
scene.add(ambientGroup);
const keyGroup = new THREE.Group();
const keyArea = new THREE.RectAreaLight(0xffe7c0, 16, 6, 8);
keyArea.position.set(3.5, 5.0, 3.5);
keyArea.lookAt(0, 0.2, 0);
keyGroup.add(keyArea);

const keyShadow = new THREE.DirectionalLight(0xffe7c0, 1.0);
keyShadow.position.set(3.5, 5.5, 3.5);
keyShadow.castShadow = true;
keyShadow.shadow.mapSize.set(2048, 2048);
keyShadow.shadow.camera.near = 0.5;
keyShadow.shadow.camera.far = 22;
keyShadow.shadow.camera.left = -3.5;
keyShadow.shadow.camera.right = 3.5;
keyShadow.shadow.camera.top = 3.5;
keyShadow.shadow.camera.bottom = -3.5;
keyShadow.shadow.bias = -0.0005;
keyShadow.shadow.normalBias = 0.02;
keyShadow.shadow.radius = 5;
keyGroup.add(keyShadow);
keyGroup.visible = state.key;
scene.add(keyGroup);

// Rim: cool backlight from the opposite side. Off by default.
const rimGroup = new THREE.Group();
const rimArea = new THREE.RectAreaLight(0xa8c0ff, 12, 5, 6);
rimArea.position.set(-4, 3, -3.5);
rimArea.lookAt(0, 0.2, 0);
rimGroup.add(rimArea);
rimGroup.visible = state.rim;
scene.add(rimGroup);

const floorGeom = new THREE.PlaneGeometry(28, 28);
const floorMat = new THREE.MeshPhysicalMaterial({
  color: 0xe6dec8,
  metalness: 0,
  roughness: 0.42,
  clearcoat: 0.55,
  clearcoatRoughness: 0.22,
  envMapIntensity: 0.9,
});
const floor = new THREE.Mesh(floorGeom, floorMat);
floor.rotation.x = -Math.PI / 2;
floor.position.y = -1.051;
floor.receiveShadow = true;
scene.add(floor);

const stage = new THREE.Group();
scene.add(stage);

let currentModel = null;

function showModel(id) {
  if (!MODELS[id]) return;
  state.current = id;

  if (currentModel) {
    stage.remove(currentModel);
    disposeObject(currentModel);
    currentModel = null;
  }

  const model = buildBottle(id);
  applyWireframe(model, state.wireframe);
  stage.add(model);
  currentModel = model;

  document.getElementById("model-name").textContent = MODELS[id].name;
  document.getElementById("model-desc").textContent = MODELS[id].desc;
  document.getElementById("model-index").textContent = MODELS[id].index;
  document.querySelectorAll(".select-btn").forEach((b) => {
    b.classList.toggle("is-active", b.dataset.model === id);
  });

  // Snap the camera to this model's front preset every time it loads.
  // Cancels any in-flight GSAP tween so a quick model switch doesn't
  // fight an ongoing camera animation.
  const front = MODELS[id].cameras.front;
  if (window.gsap) window.gsap.killTweensOf(camera.position);
  camera.position.set(front.x, front.y, front.z);
  camera.lookAt(controls.target);
}

function disposeObject(obj) {
  obj.traverse((c) => {
    if (c.geometry) c.geometry.dispose();
    if (c.material) {
      const mats = Array.isArray(c.material) ? c.material : [c.material];
      mats.forEach((m) => m.dispose());
    }
  });
}

function applyWireframe(root, on) {
  root.traverse((c) => {
    if (c.isMesh && c.material) {
      const isLabel = c.parent && c.parent.name === "label";
      const mats = Array.isArray(c.material) ? c.material : [c.material];
      mats.forEach((m) => setGhost(m, on, isLabel));
    } else if (c.isLineSegments) {
      c.visible = on;
    }
  });
  document.body.classList.toggle("is-wireframe", on);
}

function setGhost(m, on, keepFull = false) {
  if (on) {
    if (m.userData._orig === undefined) {
      m.userData._orig = {
        opacity: m.opacity,
        transparent: m.transparent,
        transmission: m.transmission,
        depthWrite: m.depthWrite,
      };
    }
    if (keepFull) {
      m.depthWrite = false;
    } else {
      m.transparent = true;
      m.opacity = 0.2;
      if (m.transmission !== undefined) m.transmission = 0;
      m.depthWrite = false;
    }
    m.needsUpdate = true;
  } else if (m.userData._orig) {
    const o = m.userData._orig;
    m.opacity = o.opacity;
    m.transparent = o.transparent;
    if (m.transmission !== undefined && o.transmission !== undefined) m.transmission = o.transmission;
    m.depthWrite = o.depthWrite;
    delete m.userData._orig;
    m.needsUpdate = true;
  }
}

document.querySelectorAll(".select-btn").forEach((btn) => {
  btn.addEventListener("click", () => showModel(btn.dataset.model));
});

const btnWire = document.getElementById("btn-wireframe");
btnWire.addEventListener("click", () => {
  state.wireframe = !state.wireframe;
  if (currentModel) applyWireframe(currentModel, state.wireframe);
  btnWire.classList.toggle("is-active", state.wireframe);
  btnWire.textContent = state.wireframe ? "Solid" : "Wireframe";
});

const btnRotate = document.getElementById("btn-rotate");
btnRotate.addEventListener("click", () => {
  state.autoRotate = !state.autoRotate;
  controls.autoRotate = state.autoRotate;
  controls.autoRotateSpeed = 1.1;
  btnRotate.classList.toggle("is-active", state.autoRotate);
});

const btnAnimate = document.getElementById("btn-animate");
btnAnimate.addEventListener("click", () => {
  if (!currentModel || state.animating) return;
  const cap = currentModel.getObjectByName("cap");
  if (!cap) return;
  state.animating = true;
  const restY = cap.position.y;
  const restRotZ = cap.rotation.z;
  window.gsap.timeline({ onComplete: () => { state.animating = false; } })
    .to(cap.position,  { y: restY + 0.55, duration: 0.6,  ease: "power2.out" })
    .to(cap.rotation,  { z: restRotZ + 0.42, duration: 0.45, ease: "power1.inOut" }, "<0.05")
    .to(cap.position,  { y: restY, duration: 0.65, ease: "power2.inOut" }, "+=0.3")
    .to(cap.rotation,  { z: restRotZ, duration: 0.55, ease: "power1.inOut" }, "<");
});

const btnAmbient = document.getElementById("btn-ambient");
btnAmbient.addEventListener("click", () => {
  state.ambient = !state.ambient;
  ambientGroup.visible = state.ambient;
  btnAmbient.classList.toggle("is-active", state.ambient);
});

const btnKey = document.getElementById("btn-key");
btnKey.addEventListener("click", () => {
  state.key = !state.key;
  keyGroup.visible = state.key;
  btnKey.classList.toggle("is-active", state.key);
});

const btnRim = document.getElementById("btn-rim");
btnRim.addEventListener("click", () => {
  state.rim = !state.rim;
  rimGroup.visible = state.rim;
  btnRim.classList.toggle("is-active", state.rim);
});

// Camera buttons read presets from the currently-active model so
// BLUSH/VERDE swap front and side relative to OBSIDIAN.
document.querySelectorAll("[data-camera]").forEach((btn) => {
  btn.addEventListener("click", () => {
    const dest = MODELS[state.current].cameras[btn.dataset.camera];
    if (!dest) return;
    window.gsap.to(camera.position, {
      x: dest.x, y: dest.y, z: dest.z,
      duration: 1.0,
      ease: "power2.inOut",
      onUpdate: () => camera.lookAt(controls.target),
    });
  });
});
function resize() {
  const w = host.clientWidth;
  const h = host.clientHeight;
  renderer.setSize(w, h, false);
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
}
const ro = new ResizeObserver(resize);
ro.observe(host);
resize();

renderer.setAnimationLoop(() => {
  controls.update();
  renderer.render(scene, camera);
});

async function start() {
  try {
    if (document.fonts && document.fonts.load) {
      // Explicitly request every weight we draw on canvas. Without
      // this, Cormorant Garamond's 300/400 weights stay un-downloaded
      // until something on-screen requests them — and canvas rendering
      // would fall back to a system serif (Garamond / Times) for
      // OBSIDIAN's lighter weight.
      await Promise.all([
        document.fonts.load('300 240px "Cormorant Garamond"'),
        document.fonts.load('400 240px "Cormorant Garamond"'),
        document.fonts.load('500 240px "Cormorant Garamond"'),
        document.fonts.load('300 40px "Inter"'),
      ]);
      // Belt and braces: also wait for any other CSS-declared fonts.
      if (document.fonts.ready) await document.fonts.ready;
    }
  } catch (e) {
  }
  showModel(state.current);
}
start();
