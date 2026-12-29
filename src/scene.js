// Adegan 3D (Three.js). Dibundel ke assets/scene.js dengan `npm run build`.
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
const small = Math.min(innerWidth, innerHeight) < 700; // HP/tablet: kualitas lebih ringan
const canvas = document.getElementById('scene');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(devicePixelRatio, small ? 1.5 : 2));
renderer.setSize(innerWidth, innerHeight);
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.1;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;

const scene = new THREE.Scene();
const HORIZON = 0x34407a, ZENITH = 0x04061a;
scene.fog = new THREE.FogExp2(0x1f2752, .017);
const camera = new THREE.PerspectiveCamera(50, innerWidth / innerHeight, 0.1, 300);
camera.position.set(5, 2.6, 9.5);

// ---------- helpers ----------
const M = (color, o = {}) => new THREE.MeshStandardMaterial({ color, roughness: .8, ...o });
const P = (color, o = {}) => new THREE.MeshPhysicalMaterial({ color, roughness: .6, ...o });
const glow = (color, i = 3) => M(color, { emissive: color, emissiveIntensity: i });
const mesh = (geo, mat, x = 0, y = 0, z = 0) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); return m; };
const box = (w, h, d) => new THREE.BoxGeometry(w, h, d);
const rbox = (w, h, d, r = .06) => new RoundedBoxGeometry(w, h, d, 3, r);
const sph = (r, a = 24, b = 16) => new THREE.SphereGeometry(r, a, b);
const cyl = (a, b, h, s = 16) => new THREE.CylinderGeometry(a, b, h, s);

// soft round dot texture (snowflakes, smoke, star glow)
const dot = document.createElement('canvas'); dot.width = dot.height = 64;
const dc = dot.getContext('2d'), grd = dc.createRadialGradient(32, 32, 0, 32, 32, 32);
grd.addColorStop(0, 'rgba(255,255,255,1)'); grd.addColorStop(1, 'rgba(255,255,255,0)');
dc.fillStyle = grd; dc.fillRect(0, 0, 64, 64);
const dotTex = new THREE.CanvasTexture(dot);

// ---------- sky: gradient dome, also used as reflection environment ----------
const skyDome = () => new THREE.Mesh(new THREE.SphereGeometry(150, 32, 16), new THREE.ShaderMaterial({
  side: THREE.BackSide, depthWrite: false, fog: false,
  uniforms: { top: { value: new THREE.Color(ZENITH) }, bottom: { value: new THREE.Color(HORIZON) } },
  vertexShader: 'varying vec3 vP; void main(){ vP = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
  fragmentShader: 'uniform vec3 top; uniform vec3 bottom; varying vec3 vP; void main(){ float h = clamp(vP.y * 1.8, 0., 1.); gl_FragColor = vec4(mix(bottom, top, pow(h, .6)), 1.); }',
}));
scene.add(skyDome());
{
  const envScene = new THREE.Scene();
  envScene.add(skyDome());
  envScene.add(mesh(sph(20), new THREE.MeshBasicMaterial({ color: new THREE.Color(1.6, 1.1, .6) }), 60, 10, 60)); // warm window glow
  envScene.add(mesh(sph(14), new THREE.MeshBasicMaterial({ color: new THREE.Color(2, 2, 2.2) }), -50, 60, -80)); // moon
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(envScene, .04).texture;
  scene.environmentIntensity = .7;
}

// ---------- lights ----------
scene.add(new THREE.HemisphereLight(0x8ea6ff, 0x1b2244, .45));
const moonLight = new THREE.DirectionalLight(0xbfd4ff, 1.5);
moonLight.position.set(-12, 18, 10);
moonLight.castShadow = true;
moonLight.shadow.mapSize.setScalar(small ? 1024 : 2048);
Object.assign(moonLight.shadow.camera, { left: -22, right: 22, top: 22, bottom: -22, near: 1, far: 70 });
moonLight.shadow.bias = -.0004; moonLight.shadow.normalBias = .03;
scene.add(moonLight);
const moon = mesh(sph(3, 32, 24), new THREE.MeshBasicMaterial({ color: new THREE.Color(4, 3.8, 3.2), fog: false }), -30, 26, -60);
moon.userData.noShadow = true; scene.add(moon);

// ---------- ground: soft snow dunes, flat in the middle where the story happens ----------
const groundGeo = new THREE.PlaneGeometry(240, 240, 140, 140);
const gp = groundGeo.attributes.position;
for (let i = 0; i < gp.count; i++) {
  const x = gp.getX(i), y = gp.getY(i), d = Math.hypot(x, y + 2);
  const dune = Math.sin(x * .08) * Math.cos(y * .07) * 1.1 + Math.sin(x * .31 + y * .23) * .18;
  gp.setZ(i, dune * THREE.MathUtils.smoothstep(d, 12, 30) + Math.random() * .03);
}
groundGeo.computeVertexNormals();
const ground = new THREE.Mesh(groundGeo, M(0xeef3ff, { roughness: .95 }));
ground.rotation.x = -Math.PI / 2;
ground.receiveShadow = true;
ground.userData.noShadow = true;
scene.add(ground);

// ---------- stars ----------
{
  const n = 1500, p = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    const t = Math.random() * Math.PI * 2, u = Math.random() * .9 + .08, r = 120;
    p.set([Math.cos(t) * Math.sqrt(1 - u * u) * r, u * r, Math.sin(t) * Math.sqrt(1 - u * u) * r], i * 3);
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3));
  scene.add(new THREE.Points(g, new THREE.PointsMaterial({ color: new THREE.Color(1.6, 1.6, 1.8), size: .45, map: dotTex, transparent: true, depthWrite: false, fog: false })));
}

// ---------- trees: tiered pines with snow caps ----------
const needle = M(0x184a30, { roughness: .9 }), snowM = M(0xf4f8ff, { roughness: .9 }), bark = M(0x5b3a22, { roughness: 1 });
const twinkles = [];
const palette = [0xff3b3b, 0xffc861, 0x4fc3ff, 0xff8ad8, 0x9cff7a];
function tree(s = 1, decorated = false) {
  const g = new THREE.Group();
  g.add(mesh(cyl(.13, .2, .7, 10), bark, 0, .35, 0));
  [[1.3, 1.2, .95], [1.1, 1.05, 1.55], [.88, .95, 2.1], [.65, .8, 2.6], [.42, .65, 3.05]].forEach(([r, h, y], i) => {
    const c = mesh(new THREE.ConeGeometry(r, h, 14), needle, 0, y, 0); c.rotation.y = i; g.add(c);
    const ch = h * .38; // snow cap follows the cone slope
    g.add(mesh(new THREE.ConeGeometry(r * .38 * 1.06, ch, 14), snowM, 0, y + h / 2 - ch / 2 + .01, 0));
  });
  if (decorated) {
    g.add(mesh(new THREE.OctahedronGeometry(.22), glow(0xffd877, 5), 0, 3.55, 0));
    for (let i = 0; i < 16; i++) { // glossy baubles
      const h = .7 + Math.random() * 2.2, a = Math.random() * Math.PI * 2, r = 1.3 - (h - .35) * .38;
      g.add(mesh(sph(.08, 16, 12), P(palette[i % 5], { metalness: .6, roughness: .15, clearcoat: 1 }), Math.cos(a) * r, h, Math.sin(a) * r));
    }
    for (let i = 0; i < 48; i++) { // spiral of fairy lights
      const f = i / 48, h = .6 + f * 2.6, a = f * Math.PI * 10, r = (1.3 - (h - .35) * .38) + .03;
      const b = mesh(sph(.035, 8, 6), glow(palette[i % 5]), Math.cos(a) * r, h, Math.sin(a) * r);
      b.userData.noShadow = true; twinkles.push(b); g.add(b);
    }
  }
  g.scale.setScalar(s);
  return g;
}
const mainTree = tree(1.2, true); mainTree.position.set(1.8, 0, -3.8); scene.add(mainTree);
for (let i = 0; i < 40; i++) {
  const a = Math.PI + Math.random() * Math.PI, r = 16 + Math.random() * 34; // only behind/beside the scene, never between it and the camera
  const x = Math.cos(a) * r, z = Math.sin(a) * r * .8 + 2;
  if (x > 8 && z > -9) { i--; continue; } // keep the right-front area clear: cameras for Bab 1 & 3 sit there
  const t = tree(.8 + Math.random() * 1.6); t.position.set(x, 0, z); t.rotation.y = Math.random() * 6; scene.add(t);
}

// ---------- house with gable roof, lights and chimney smoke (Bab 1 & 3) ----------
const house = new THREE.Group(); house.position.set(6, 0, -4); scene.add(house);
const logs = M(0x6e4128, { roughness: .9 }), planks = M(0x4a2a1c, { roughness: .9 }), trim = M(0xf1e6d2, { roughness: .7 });
house.add(mesh(rbox(3, 2, 2.6, .04), logs, 0, 1, 0));
const ROOF = .6, ridgeY = 2 + 1.3 * Math.tan(ROOF);
[1, -1].forEach(side => {
  const n = new THREE.Vector3(0, Math.cos(ROOF), side * Math.sin(ROOF));
  const roofP = mesh(box(3.6, .12, 1.94), planks, 0, ridgeY - .8 * Math.tan(ROOF) + .06, side * .8); roofP.rotation.x = side * ROOF; house.add(roofP);
  const snow = mesh(rbox(3.7, .14, 2.0, .06), snowM); snow.position.copy(roofP.position).addScaledVector(n, .12); snow.rotation.x = side * ROOF; house.add(snow);
});
const gable = new THREE.Shape([new THREE.Vector2(-1.3, 0), new THREE.Vector2(1.3, 0), new THREE.Vector2(0, ridgeY - 2)]);
[1.45, -1.55].forEach(x => { const g = mesh(new THREE.ExtrudeGeometry(gable, { depth: .1, bevelEnabled: false }), logs, x, 2, 0); g.rotation.y = Math.PI / 2; house.add(g); });
house.add(mesh(rbox(.45, 1.3, .45, .03), M(0x8a3a2c, { roughness: .95 }), .8, 2.9, -.5));
house.add(mesh(rbox(.55, .1, .55, .04), snowM, .8, 3.58, -.5));
const chimneyTop = new THREE.Vector3(6.8, 3.65, -4.5);
const windowM = glow(0xffb85c, 2.5);
[[-.75, 1.2, 1.31, 0], [1.51, 1.2, 0, Math.PI / 2]].forEach(([x, y, z, ry]) => {
  const w = new THREE.Group(); w.position.set(x, y, z); w.rotation.y = ry; house.add(w);
  w.add(mesh(box(.7, .6, .04), windowM));
  w.add(mesh(box(.82, .08, .08), trim, 0, -.34, .02)); w.add(mesh(box(.82, .06, .06), trim, 0, .33, .02));
  w.add(mesh(box(.04, .6, .06), trim, 0, 0, .03)); w.add(mesh(box(.7, .04, .06), trim, 0, 0, .03));
});
house.add(mesh(rbox(.6, 1.1, .08, .02), M(0x3b2216, { roughness: .7 }), .6, .55, 1.32));
const wreath = mesh(new THREE.TorusGeometry(.15, .05, 10, 24), M(0x1f5a33, { roughness: 1 }), .6, .85, 1.39); house.add(wreath);
house.add(mesh(sph(.045), P(0xc8102e, { clearcoat: 1 }), .6, .7, 1.42));
const houseLight = new THREE.PointLight(0xffa64d, 10, 9, 2); houseLight.position.set(-.7, 1.2, 2.2); house.add(houseLight);
const eaveY = ridgeY - 1.6 * Math.tan(ROOF) - .04;
for (let i = 0; i <= 17; i++) { // string lights along the front eave
  const x = -1.7 + i * .2, b = mesh(sph(.04, 8, 6), glow(palette[i % 5], 4), x, eaveY - Math.abs(Math.sin(i * 1.05)) * .06, 1.62);
  b.userData.noShadow = true; twinkles.push(b); house.add(b);
}
const smoke = [];
for (let i = 0; i < 16; i++) {
  const p = new THREE.Sprite(new THREE.SpriteMaterial({ map: dotTex, color: 0x9aa3b8, transparent: true, depthWrite: false }));
  smoke.push(p); scene.add(p);
}

// ---------- lamp posts ----------
const lamps = [];
[[-3.5, 6.5], [-10, -3]].forEach(([x, z]) => {
  const g = new THREE.Group(); g.position.set(x, 0, z); scene.add(g);
  const iron = M(0x1c1f26, { metalness: .8, roughness: .4 });
  g.add(mesh(cyl(.05, .08, 2.4, 10), iron, 0, 1.2, 0));
  g.add(mesh(rbox(.26, .36, .26, .03), glow(0xffc27a, 3), 0, 2.55, 0));
  g.add(mesh(new THREE.ConeGeometry(.24, .2, 4), iron, 0, 2.83, 0));
  g.add(mesh(new THREE.ConeGeometry(.2, .12, 4), snowM, 0, 2.92, 0));
  const l = new THREE.PointLight(0xffc27a, 6, 9, 2); l.position.y = 2.45; g.add(l); lamps.push(l);
});

// ---------- stable + star of Bethlehem (Bab 4) ----------
const stable = new THREE.Group(); stable.position.set(-7, 0, -6); stable.rotation.y = .45; scene.add(stable);
const wood = M(0x6b4528, { roughness: .95 }), hay = M(0xd9b45a, { roughness: 1 });
stable.add(mesh(box(4.2, .1, 3), hay, 0, .05, 0));
for (let i = 0; i < 7; i++) stable.add(mesh(rbox(.58, 2.6, .15, .03), i % 2 ? wood : M(0x5e3c22, { roughness: .95 }), -1.8 + i * .6, 1.3, -1.45)); // back planks
[-2, 2].forEach(x => { stable.add(mesh(cyl(.09, .1, 2.7, 8), wood, x, 1.35, 1.3)); stable.add(mesh(rbox(.12, 2.6, 2.9, .03), wood, x, 1.3, 0)); });
const sRoof = mesh(box(4.8, .15, 3.6), M(0x4a301c), 0, 2.75, 0); sRoof.rotation.x = .18; stable.add(sRoof);
const sSnow = mesh(rbox(4.9, .14, 3.7, .06), snowM, 0, 2.87, 0); sSnow.rotation.x = .18; stable.add(sSnow);
stable.add(mesh(rbox(1.1, .45, .6, .04), wood, 0, .35, 0));
stable.add(mesh(rbox(1, .14, .5, .06), hay, 0, .62, 0));
const baby = mesh(new THREE.CapsuleGeometry(.12, .3, 8, 16), glow(0xfff1d6, .9), 0, .76, 0); baby.rotation.z = Math.PI / 2; stable.add(baby);
function figure(robe, x, h) {
  const g = new THREE.Group(); g.position.set(x, 0, .1);
  g.add(mesh(new THREE.ConeGeometry(.36, h, 24), P(robe, { sheen: 1, sheenColor: 0xffffff, roughness: .8 }), 0, h / 2, 0));
  g.add(mesh(sph(.17), M(0xd9a682, { roughness: .6 }), 0, h + .1, 0));
  g.add(mesh(new THREE.ConeGeometry(.22, .35, 24), P(robe, { roughness: .8 }), 0, h + .22, -.03));
  return g;
}
stable.add(figure(0x2f5fb3, -1, 1.1));
const joseph = figure(0x7a5634, 1, 1.25); joseph.add(mesh(cyl(.03, .03, 1.8, 8), wood, .35, .9, .1)); stable.add(joseph);
const stableLight = new THREE.PointLight(0xffc98a, 2.5, 5, 2); stableLight.position.set(0, 1.6, .4); stable.add(stableLight);
const star = mesh(new THREE.OctahedronGeometry(.55), glow(0xfff2b0, 4.5), 0, 6.5, 0); star.scale.y = 1.6; star.userData.noShadow = true; stable.add(star);
const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: dotTex, color: 0xffe9a0, opacity: .55, blending: THREE.AdditiveBlending, depthWrite: false, fog: false })); halo.position.set(0, 6.5, 0); stable.add(halo);
const starLight = new THREE.PointLight(0xffe2a0, 18, 16, 2); starLight.position.set(0, 4.5, 1.5); stable.add(starLight);

// ---------- Santa (velvet coat, fur trim) ----------
const red = P(0xa50f24, { roughness: .7, sheen: 1, sheenRoughness: .4, sheenColor: 0xff7a8a });
const white = P(0xf6f7fb, { roughness: 1, sheen: 1, sheenColor: 0xffffff });
const skin = M(0xefc0a0, { roughness: .55 }), black = M(0x141414, { roughness: .4 });
const gold = M(0xd9a441, { metalness: 1, roughness: .28 });
function santa() {
  const g = new THREE.Group();
  const body = mesh(sph(.55), red, 0, .75, 0); body.scale.y = 1.1; g.add(body);
  const hem = mesh(new THREE.TorusGeometry(.46, .09, 12, 32), white, 0, .3, 0); hem.rotation.x = Math.PI / 2; g.add(hem);
  const belt = mesh(new THREE.TorusGeometry(.53, .07, 12, 32), black, 0, .62, 0); belt.rotation.x = Math.PI / 2; g.add(belt);
  g.add(mesh(rbox(.2, .16, .05, .02), gold, 0, .62, .58));
  g.add(mesh(sph(.3), skin, 0, 1.45, 0));
  const beard = mesh(sph(.31), white, 0, 1.28, .12); beard.scale.set(1.05, 1.2, .8); g.add(beard);
  [-1, 1].forEach(x => {
    const mo = mesh(sph(.09), white, x * .09, 1.39, .27); mo.scale.set(1.4, .6, .7); mo.rotation.z = x * -.3; g.add(mo);
    g.add(mesh(sph(.06), M(0xf0a0a0, { roughness: .6 }), x * .17, 1.47, .22));
    g.add(mesh(sph(.035, 12, 8), black, x * .1, 1.55, .26));
    const brow = mesh(sph(.05), white, x * .1, 1.62, .25); brow.scale.set(1.5, .5, .6); g.add(brow);
  });
  g.add(mesh(sph(.07), M(0xe08a7a, { roughness: .5 }), 0, 1.45, .3));
  const brim = mesh(new THREE.TorusGeometry(.27, .085, 12, 32), white, 0, 1.65, 0); brim.rotation.x = Math.PI / 2; g.add(brim);
  const hat = mesh(new THREE.ConeGeometry(.28, .6, 24), red, .05, 1.93, -.05); hat.rotation.z = -.35; hat.rotation.x = -.2; g.add(hat);
  g.add(mesh(sph(.09), white, .17, 2.17, -.12));
  const arm = side => {
    const p = new THREE.Group(); p.position.set(side * .5, 1.05, 0);
    p.add(mesh(new THREE.CapsuleGeometry(.11, .4, 6, 12), red, 0, -.27, 0));
    p.add(mesh(cyl(.13, .13, .1), white, 0, -.55, 0));
    p.add(mesh(sph(.11), black, 0, -.66, 0));
    p.rotation.z = side * .35; g.add(p); return p;
  };
  g.userData.armL = arm(-1); g.userData.armR = arm(1);
  [-.22, .22].forEach(x => {
    const leg = mesh(new THREE.CapsuleGeometry(.12, .3, 6, 12), red, x, .3, .45); leg.rotation.x = Math.PI / 2; g.add(leg);
    g.add(mesh(rbox(.24, .28, .32, .07), black, x, .25, .76));
  });
  return g;
}

// ---------- reindeer ----------
const fur = M(0x7a4e2a, { roughness: 1 }), belly = M(0xc9a27a, { roughness: 1 }), dark = M(0x2e1d10, { roughness: .9 });
const strap = P(0x8e1020, { roughness: .5, clearcoat: .6 });
function reindeer() {
  const g = new THREE.Group(); g.userData.legs = [];
  const body = mesh(new THREE.CapsuleGeometry(.22, .6, 8, 16), fur, 0, .85, 0); body.rotation.x = Math.PI / 2; g.add(body);
  const bel = mesh(new THREE.CapsuleGeometry(.16, .45, 8, 16), belly, 0, .76, 0); bel.rotation.x = Math.PI / 2; g.add(bel);
  const harness = mesh(new THREE.TorusGeometry(.23, .035, 8, 24), strap, 0, .85, .15); g.add(harness);
  [-1, 1].forEach(s => g.add(mesh(sph(.045, 12, 8), gold, s * .22, .78, .15)));
  const neck = mesh(cyl(.09, .13, .5, 12), fur, 0, 1.15, .4); neck.rotation.x = .55; g.add(neck);
  const head = mesh(sph(.16), fur, 0, 1.38, .58); head.scale.set(1, .9, 1.35); g.add(head);
  g.add(mesh(sph(.06), dark, 0, 1.35, .79));
  [-1, 1].forEach(s => {
    g.add(mesh(sph(.025, 10, 8), black, s * .09, 1.45, .7));
    const ear = mesh(sph(.06), fur, s * .14, 1.5, .5); ear.scale.set(.5, 1.3, .4); ear.rotation.z = s * -.6; g.add(ear);
    const a = mesh(cyl(.02, .03, .42, 6), dark, s * .11, 1.64, .48); a.rotation.z = s * -.45; g.add(a);
    const b = mesh(cyl(.015, .02, .2, 6), dark, s * .2, 1.74, .56); b.rotation.x = .6; g.add(b);
    const c = mesh(cyl(.015, .02, .18, 6), dark, s * .17, 1.66, .4); c.rotation.x = -.6; g.add(c);
  });
  g.add(mesh(sph(.07), white, 0, .95, -.55));
  [[-.13, .3], [.13, .3], [-.13, -.3], [.13, -.3]].forEach(([x, z], i) => {
    const p = new THREE.Group(); p.position.set(x, .75, z);
    p.add(mesh(new THREE.CapsuleGeometry(.045, .55, 6, 10), fur, 0, -.35, 0));
    p.add(mesh(cyl(.05, .055, .08, 10), dark, 0, -.7, 0));
    p.userData.phase = i % 2 ? Math.PI : 0;
    g.add(p); g.userData.legs.push(p);
  });
  return g;
}

// ---------- sleigh rig (santa + sleigh + reindeer) ----------
const lacquer = P(0x9e0f22, { roughness: .35, clearcoat: 1, clearcoatRoughness: .12 });
const rig = new THREE.Group(); scene.add(rig);
const sleigh = new THREE.Group(); rig.add(sleigh);
sleigh.add(mesh(rbox(1.4, .45, 2.2, .12), lacquer, 0, .5, 0));
sleigh.add(mesh(rbox(1.4, 1.05, .3, .12), lacquer, 0, .95, -1));
sleigh.add(mesh(rbox(1.5, .08, 2.3, .03), gold, 0, .74, 0));
sleigh.add(mesh(rbox(1.2, .1, 1.4, .05), P(0x2c5e3f, { sheen: 1, roughness: .9 }), 0, .76, -.05)); // velvet seat
const curl = mesh(new THREE.TorusGeometry(.35, .12, 12, 24, Math.PI), lacquer, 0, .55, 1.1); curl.rotation.y = Math.PI / 2; sleigh.add(curl);
[-.6, .6].forEach(x => {
  sleigh.add(mesh(rbox(.07, .07, 2.6, .03), gold, x, .1, .1));
  const r = mesh(new THREE.TorusGeometry(.25, .035, 8, 16, Math.PI / 2), gold, x, .35, 1.4); r.rotation.y = Math.PI / 2; sleigh.add(r);
  sleigh.add(mesh(cyl(.03, .03, .3, 8), gold, x, .25, -.5));
});
const sack = mesh(sph(.5), M(0x8a6a45, { roughness: 1 }), 0, 1.05, -.6); sack.scale.set(1, 1.1, .9); sleigh.add(sack);
[[.3, 1.35, -.4, 0x1f8a4c], [-.25, 1.4, -.55, 0x2a62c9]].forEach(([x, y, z, c]) => sleigh.add(mesh(rbox(.3, .3, .3, .03), P(c, { clearcoat: .8 }), x, y, z)));
const s = santa(); s.position.set(0, .2, -.1); s.scale.setScalar(.85); rig.add(s);
const deer = [];
[[-.45, 2.1], [.45, 2.1], [-.45, 3.3], [.45, 3.3]].forEach(([x, z]) => { const d = reindeer(); d.position.set(x, 0, z); rig.add(d); deer.push(d); });
[-.45, .45].forEach(x => { const r = mesh(cyl(.015, .015, 2.6, 6), strap, x, .9, 2.1); r.rotation.x = Math.PI / 2; rig.add(r); });

// ---------- coins (Bab 1) & gift (Bab 3) ----------
const coins = new THREE.Group(); coins.position.set(5.25, 0, -2.5); scene.add(coins);
const coinM = M(0xffcf4a, { metalness: 1, roughness: .2, emissive: 0xffb000, emissiveIntensity: .6 });
for (let i = 0; i < 12; i++) { const c = mesh(cyl(.12, .12, .03, 24), coinM); c.rotation.x = Math.PI / 2; coins.add(c); }
const gift = new THREE.Group(); scene.add(gift);
gift.add(mesh(rbox(.45, .45, .45, .04), P(0x1f8a4c, { clearcoat: .8 })));
gift.add(mesh(box(.47, .47, .1), gold)); gift.add(mesh(box(.1, .47, .47), gold));
gift.visible = false;

// shadows for every solid object
scene.traverse(o => { if (o.isMesh && !o.userData.noShadow && !o.material.isShaderMaterial) o.castShadow = o.receiveShadow = true; });

// ---------- snow ----------
const SN = reduced ? 400 : small ? 1200 : 2600;
const snowPos = new Float32Array(SN * 3), snowVel = new Float32Array(SN);
for (let i = 0; i < SN; i++) {
  snowPos.set([(Math.random() - .5) * 80, Math.random() * 30, (Math.random() - .5) * 70 - 5], i * 3);
  snowVel[i] = .6 + Math.random() * 1.2;
}
const snowGeo = new THREE.BufferGeometry(); snowGeo.setAttribute('position', new THREE.BufferAttribute(snowPos, 3));
scene.add(new THREE.Points(snowGeo, new THREE.PointsMaterial({ size: .2, map: dotTex, transparent: true, opacity: .95, depthWrite: false })));

// ---------- post-processing: bloom makes lights, windows and the star glow ----------
const composer = new EffectComposer(renderer);
composer.addPass(new RenderPass(scene, camera));
const bloom = new UnrealBloomPass(new THREE.Vector2(innerWidth, innerHeight), .6, .45, 1.1);
composer.addPass(bloom);
composer.addPass(new OutputPass());

// ---------- scenes (one per story section) ----------
// yaw: rig faces +z at 0; rotation.y = yaw
const SCENES = [
  { cam: [5.5, 2.6, 9.5], look: [0.8, 1.4, 0], rig: [2, 0, 2], yaw: 1.1 },
  { cam: [10.5, 3, 5], look: [3.2, 1.6, -1.4], rig: [4.2, 0, .8], yaw: -Math.PI / 2, coins: 1 },
  { cam: [0, 8, 25], look: 'rig', fly: 1 },
  { cam: [12, 7.5, 5.5], look: [6.6, 4, -3.2], rig: [7.4, 5.6, -1.6], yaw: -Math.PI / 2, gift: 1 },
  { cam: [-1, 3.4, 4.5], look: [-5, 2.2, -4.2], rig: [-2.6, 0, -3.6], yaw: -Math.PI / 2 },
  { cam: [-2.5, 4.5, 6], look: [-7, 4, -6], rig: [-2.6, 0, -3.6], yaw: -Math.PI / 2 },
  { cam: [0, 10, 27], look: 'rig', fly: 1 },
];
let current = 0;
const so = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) current = +e.target.dataset.scene; }), { rootMargin: '-45% 0px -45% 0px' });
document.querySelectorAll('[data-scene]').forEach(el => so.observe(el));

const mouse = { x: 0, y: 0 };
if (!reduced) addEventListener('pointermove', e => { mouse.x = e.clientX / innerWidth - .5; mouse.y = e.clientY / innerHeight - .5; });

// ---------- animate ----------
const camTarget = new THREE.Vector3(), lookTarget = new THREE.Vector3(1, 1.4, 0), lookNow = lookTarget.clone();
const rigTarget = new THREE.Vector3(), tmp = new THREE.Vector3();
let flyAmt = 0, coinAmt = 0, yawNow = 1.1;
const clock = new THREE.Clock();
rig.position.set(2, 0, 2);

function frame() {
  const dt = Math.min(clock.getDelta(), .05), t = clock.elapsedTime, sc = SCENES[current];
  const k = 1 - Math.exp(-dt * 2.2);

  // rig path
  let yawT;
  if (sc.fly) {
    const a = t * .28;
    rigTarget.set(Math.cos(a) * 13, 7 + Math.sin(a * 3) * .7, Math.sin(a) * 9 - 3);
    yawT = Math.atan2(-Math.sin(a) * 13, Math.cos(a) * 9);
  } else {
    rigTarget.fromArray(sc.rig);
    yawT = sc.yaw;
  }
  rig.position.lerp(rigTarget, k);
  let dy = yawT - yawNow; dy = Math.atan2(Math.sin(dy), Math.cos(dy));
  yawNow += dy * k * 1.5;
  rig.rotation.y = yawNow;
  flyAmt += ((sc.fly || sc.gift ? 1 : 0) - flyAmt) * k;
  rig.rotation.x = -.08 * flyAmt + Math.sin(t * 2) * .03 * flyAmt;
  if (!sc.fly && !sc.gift) rig.position.y = Math.max(0, rig.position.y);

  // santa & reindeer
  s.userData.armR.rotation.z = THREE.MathUtils.lerp(.35, 2.6 + Math.sin(t * 6) * .35, sc.fly ? .3 : 1);
  s.userData.armL.rotation.x = -.6 * flyAmt;
  s.position.y = .2 + Math.abs(Math.sin(t * 3)) * .04;
  deer.forEach((d, i) => {
    d.position.y = Math.sin(t * 8 + i) * .12 * flyAmt;
    d.userData.legs.forEach(l => (l.rotation.x = Math.sin(t * 10 + l.userData.phase + i) * .7 * flyAmt + .2 * flyAmt));
  });

  // coins falling into the window (Bab 1)
  coinAmt += ((sc.coins ? 1 : 0) - coinAmt) * k;
  coins.visible = coinAmt > .02;
  coins.children.forEach((c, i) => {
    const p = (t * .5 + i / 12) % 1;
    c.position.set(Math.sin(i * 2.4) * .35, 3.2 - p * 2.2, Math.cos(i * 2.4) * .2 + p * .4);
    c.rotation.z = t * 4 + i;
    c.scale.setScalar(coinAmt * (1 - p * .4));
  });

  // gift dropping down the chimney (Bab 3)
  gift.visible = !!sc.gift && rig.position.distanceTo(rigTarget) < 1.5;
  if (gift.visible) {
    const p = (t * .55) % 1;
    sack.getWorldPosition(tmp);
    gift.position.lerpVectors(tmp, chimneyTop, p);
    gift.position.y += Math.sin(p * Math.PI) * .6;
    gift.rotation.set(t * 2, t * 3, 0);
    gift.scale.setScalar(1 - p * .5);
  }

  // chimney smoke
  smoke.forEach((p, i) => {
    const f = (t * .18 + i / smoke.length) % 1;
    p.position.set(chimneyTop.x + f * 1.4 + Math.sin(t + i) * .15, chimneyTop.y + f * 3.2, chimneyTop.z + Math.cos(t * .7 + i) * .15);
    p.scale.setScalar(.4 + f * 1.8);
    p.material.opacity = Math.sin(f * Math.PI) * .32;
  });

  // twinkle, warm flicker & star
  twinkles.forEach((o, i) => (o.material.emissiveIntensity = 3 + 2.5 * Math.sin(t * 3 + i * 1.7)));
  const flicker = Math.sin(t * 13) * .5 + Math.sin(t * 7.3) * .5;
  houseLight.intensity = 10 + flicker * 1.5;
  windowM.emissiveIntensity = 2.5 + flicker * .2;
  lamps.forEach((l, i) => (l.intensity = 6 + Math.sin(t * 9 + i * 3) * .4));
  star.rotation.y = t * .6;
  halo.scale.setScalar(4 + Math.sin(t * 2) * .4);

  // snow
  const arr = snowGeo.attributes.position.array;
  for (let i = 0; i < SN; i++) {
    arr[i * 3 + 1] -= snowVel[i] * dt;
    arr[i * 3] += Math.sin(t + i) * dt * .3;
    if (arr[i * 3 + 1] < 0) arr[i * 3 + 1] = 30;
  }
  snowGeo.attributes.position.needsUpdate = true;

  // camera
  if (sc.look === 'rig') lookTarget.copy(rig.position).add(tmp.set(0, 1, 0)); else lookTarget.fromArray(sc.look);
  camTarget.fromArray(sc.cam);
  if (portrait()) camTarget.sub(lookTarget).multiplyScalar(1.6).add(lookTarget); // narrow screen: step back so the subject fits
  camTarget.x += mouse.x * 1.2; camTarget.y -= mouse.y * .6;
  camera.position.lerp(camTarget, k);
  lookNow.lerp(lookTarget, k * 1.4);
  camera.lookAt(lookNow);

  if (quality > 1) composer.render(); else renderer.render(scene, camera);
  adapt(dt);
  requestAnimationFrame(frame);
}

// Auto quality: if the device can't hold ~40 fps, step down (2 = full, 1 = no bloom/shadows, 0 = also lower resolution).
let quality = 2, fpsTime = 0, fpsFrames = 0, warmup = 2;
function adapt(dt) {
  if (document.hidden || quality === 0) return;
  fpsTime += dt; fpsFrames++;
  if (fpsTime < 2) return;
  const fps = fpsFrames / fpsTime; fpsTime = fpsFrames = 0;
  if (warmup-- > 0 || fps >= 40) return; // skip the first seconds while shaders compile
  quality--;
  if (quality === 1) { moonLight.castShadow = false; ground.receiveShadow = false; }
  else { renderer.setPixelRatio(1); fit(); }
}

// On wide screens, shift the 3D view right so the text panel (left) doesn't cover the action.
const portrait = () => innerWidth < innerHeight;
function fit() {
  camera.aspect = innerWidth / innerHeight;
  if (innerWidth >= 900) camera.setViewOffset(innerWidth, innerHeight, -innerWidth * .2, 0, innerWidth, innerHeight);
  else if (portrait()) camera.setViewOffset(innerWidth, innerHeight, 0, innerHeight * .22, innerWidth, innerHeight);
  else camera.clearViewOffset();
  camera.updateProjectionMatrix();
  renderer.setSize(innerWidth, innerHeight);
  composer.setPixelRatio(renderer.getPixelRatio());
  composer.setSize(innerWidth, innerHeight);
}
fit(); addEventListener('resize', fit);
frame();
