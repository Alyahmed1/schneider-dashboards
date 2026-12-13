import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";

export type Layer = "all" | "hvac" | "power" | "security" | "it" | "parking" | "water" | "alarms";
export type Mode = "3d" | "2d";

export const FLOORS = [
  { id: "B1", name: "Basement", use: "Parking · Plant" },
  { id: "GF", name: "Ground", use: "Lobby · Security" },
  { id: "L1", name: "Level 1", use: "Data Center · NOC" },
  { id: "L2", name: "Level 2", use: "Offices" },
  { id: "L3", name: "Level 3", use: "Offices" },
  { id: "L4", name: "Level 4", use: "Offices" },
  { id: "L5", name: "Level 5", use: "Executive" },
  { id: "RF", name: "Roof", use: "Mechanical · Solar" },
] as const;
export type FloorId = (typeof FLOORS)[number]["id"];

export type Hotspot = { id: string; floor: FloorId; label: string; system: string; detail: string; ago: string; pos: [number, number, number] };
/** Alarm points shown in the building and in the alarm list. */
export const HOTSPOTS: Hotspot[] = [
  { id: "rack-b4", floor: "L1", label: "Rack B4 inlet temperature high", system: "Data Center", detail: "Inlet 29.4 °C, limit 27 °C", ago: "34 min", pos: [2.6, 0.5, -1.2] },
  { id: "ups-door", floor: "GF", label: "UPS room door held open", system: "Access Control", detail: "Door D-014, open 52 min", ago: "52 min", pos: [-4.4, 0.5, 2.0] },
  { id: "ahu-2", floor: "RF", label: "AHU-2 filter ΔP high", system: "BMS", detail: "ΔP 312 Pa, limit 250 Pa", ago: "1 h 18 m", pos: [-3.2, 0.7, -1.4] },
  { id: "cam-11", floor: "L3", label: "Camera video loss · CAM-011", system: "CCTV", detail: "No signal on corridor camera", ago: "1 h 35 m", pos: [4.8, 0.7, 2.6] },
  { id: "pf-b1", floor: "B1", label: "Power factor below target", system: "Energy", detail: "PF 0.91, target 0.95", ago: "4 h 20 m", pos: [3.5, 0.4, -2.5] },
  { id: "chiller-2", floor: "B1", label: "Chiller 2 discharge pressure high", system: "BMS", detail: "18.6 bar, limit 17 bar", ago: "2 h 5 m", pos: [-2.6, 0.5, -2.6] },
  { id: "leak-b1", floor: "B1", label: "Water leak sensor wet · plant room", system: "Water", detail: "Sensor WL-03 wet since 14:02", ago: "20 min", pos: [-4.4, 0.4, 2.4] },
  { id: "gate-gf", floor: "GF", label: "Car park barrier fault · Exit B", system: "Parking", detail: "Barrier arm not closing", ago: "42 min", pos: [1.5, 0.5, 4.0] },
  { id: "lift-3", floor: "L2", label: "Lift 3 door sensor fault", system: "Lifts", detail: "Door re-opened 6 times", ago: "55 min", pos: [4.2, 0.5, -2.0] },
  { id: "smoke-l4", floor: "L4", label: "Smoke detector dirty / drift", system: "Fire", detail: "Detector SD-412 sensitivity 82 %", ago: "3 h 10 m", pos: [-3.8, 0.5, 1.6] },
  { id: "reader-l5", floor: "L5", label: "Access reader offline · Executive", system: "Access Control", detail: "Reader AR-508 no heartbeat", ago: "1 h 5 m", pos: [1.2, 0.5, 2.6] },
];

const GREEN = 0x3dcd58;
const CYAN = 0x3ec6e0;
const PURPLE = 0x9b4dff;
const RED = 0xef4b5b;
const WHITE = 0xe8f1f8;
const STONE = 0xb7b0a3;
const GLASS = 0x2f6db3;
const STEEL = 0x4b5461;
const CURVE = 3.2;
const FW = 12;
const FD = 8;
const H = 1.1;

function rng(seed: number) {
  let s = seed;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

type Mat = { m: THREE.Material & { opacity: number; transparent: boolean }; base: number };

type FloorObj = { id: FloorId; idx: number; group: THREE.Group; mats: Mat[]; layers: Map<string, THREE.Group>; slab: THREE.Mesh };

export class Twin {
  private el: HTMLElement;
  private renderer: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera: THREE.PerspectiveCamera;
  private controls: OrbitControls;
  private floors: FloorObj[] = [];
  private hot: { h: Hotspot; sprite: THREE.Sprite; tag: HTMLDivElement }[] = [];
  private ray = new THREE.Raycaster();
  private raf = 0;
  private explode = 0;
  private explodeGoal = 0;
  private mode: Mode = "3d";
  private selected: FloorId | null = null;
  private layer: Layer = "all";
  private goal: { pos: THREE.Vector3; target: THREE.Vector3 } | null = null;
  private ro: ResizeObserver;
  private onPick: (p: { type: "floor" | "hotspot"; id: string }) => void;
  private down = { x: 0, y: 0 };
  private t0 = performance.now();
  private disposed = false;
  private tagW = new WeakMap<HTMLElement, number>();
  private userMoved = false;
  private dragging = false;
  private spinWanted = true;
  private lastTouch = 0;
  private scenery = new THREE.Group();

  constructor(el: HTMLElement, opts: { onPick: (p: { type: "floor" | "hotspot"; id: string }) => void }) {
    this.el = el;
    this.onPick = opts.onPick;
    this.renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.25));
    this.renderer.setClearColor(0x000000, 0);
    el.appendChild(this.renderer.domElement);
    this.renderer.domElement.className = "twin-canvas";

    this.camera = new THREE.PerspectiveCamera(38, 1, 0.1, 200);
    this.camera.position.set(14.5, 10.5, 16.5);
    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.target.set(0, 3.9, 0);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.08;
    this.controls.minDistance = 6;
    this.controls.maxDistance = 46;
    this.controls.maxPolarAngle = Math.PI * 0.49;
    this.controls.autoRotate = true;
    this.controls.autoRotateSpeed = 0.7;
    this.controls.addEventListener("start", () => {
      this.dragging = true;
      this.userMoved = true;
      this.goal = null;
    });
    this.controls.addEventListener("end", () => {
      this.dragging = false;
      this.lastTouch = performance.now();
    });

    this.scene.add(new THREE.HemisphereLight(0xcfe4ff, 0x6b7280, 1.0));
    const sun = new THREE.DirectionalLight(0xfff3dc, 1.5);
    sun.position.set(12, 18, 9);
    this.scene.add(sun);
    this.scene.add(new THREE.AmbientLight(0xffffff, 0.45));

    // sky that fades into the ground at the horizon
    const sky = document.createElement("canvas");
    sky.width = 4; sky.height = 256;
    const sg = sky.getContext("2d")!;
    const gr = sg.createLinearGradient(0, 0, 0, 256);
    gr.addColorStop(0, "#2a67b8"); gr.addColorStop(0.55, "#6fa8dc"); gr.addColorStop(1, "#cfe3f3");
    sg.fillStyle = gr; sg.fillRect(0, 0, 4, 256);
    const skyTex = new THREE.CanvasTexture(sky);
    skyTex.colorSpace = THREE.SRGBColorSpace;
    this.scene.background = skyTex;
    this.scene.fog = new THREE.Fog(0xa9c8e4, 70, 230);

    this.scene.add(this.scenery);
    this.buildScenery();

    this.build();

    const d = this.renderer.domElement;
    d.addEventListener("pointerdown", (e) => (this.down = { x: e.clientX, y: e.clientY }));
    d.addEventListener("pointerup", (e) => {
      if (Math.hypot(e.clientX - this.down.x, e.clientY - this.down.y) < 5) this.pick(e);
    });

    this.ro = new ResizeObserver(() => this.resize());
    this.ro.observe(el);
    this.resize();
    this.loop();
  }

  /* ───────── building ───────── */
  private mat(color: number, opacity = 1, emissive = 0): THREE.MeshStandardMaterial {
    return new THREE.MeshStandardMaterial({ color, transparent: opacity < 1, opacity, emissive, emissiveIntensity: emissive ? 0.6 : 0, roughness: 0.55, metalness: 0.1 });
  }

  private add(f: FloorObj, parent: THREE.Object3D, geo: THREE.BufferGeometry, color: number, pos: [number, number, number], opacity = 1, emissive = 0): THREE.Mesh {
    const m = this.mat(color, opacity, emissive);
    const mesh = new THREE.Mesh(geo, m);
    mesh.position.set(...pos);
    parent.add(mesh);
    f.mats.push({ m, base: opacity });
    return mesh;
  }

  private layerGroup(f: FloorObj, name: string): THREE.Group {
    const g = new THREE.Group();
    g.userData.layer = name;
    f.group.add(g);
    f.layers.set(name, g);
    return g;
  }

  private build() {
    const r = rng(7);
    FLOORS.forEach((fl, idx) => {
      const group = new THREE.Group();
      group.position.y = idx * H;
      this.scene.add(group);
      const f: FloorObj = { id: fl.id, idx, group, mats: [], layers: new Map(), slab: null as unknown as THREE.Mesh };
      const w = idx <= 1 ? FW + 2 : FW;
      const d = idx <= 1 ? FD + 2 : FD;

      // slab + glass + outline
      f.slab = this.add(f, group, new THREE.BoxGeometry(w, 0.1, d), CYAN, [0, 0, 0], 0.22);
      f.slab.userData.floor = fl.id;
      if (fl.id !== "RF") {
        this.facade(f, group, w, d);
        // columns
        for (const cx of [-w / 2 + 0.2, 0, w / 2 - 0.2]) for (const cz of [-d / 2 + 0.2, d / 2 - 0.2]) this.add(f, group, new THREE.BoxGeometry(0.12, H - 0.1, 0.12), STONE, [cx, H / 2, cz], 0.5);
      } else {
        // flat roof canopy on slim columns, like the real building
        this.add(f, group, new THREE.BoxGeometry(w + 1.6, 0.12, d + 1.4), STEEL, [0, 1.2, 0], 0.38);
        for (const [cx, cz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]] as const) this.add(f, group, new THREE.BoxGeometry(0.14, 1.2, 0.14), STONE, [cx * (w / 2 - 0.3), 0.6, cz * (d / 2 - 0.3)], 0.95);
        this.add(f, group, new THREE.BoxGeometry(w, 0.16, d), STONE, [0, 0.07, 0], 0.95);
      }

      const hv = this.layerGroup(f, "hvac");
      const pw = this.layerGroup(f, "power");
      const sc = this.layerGroup(f, "security");
      const it = this.layerGroup(f, "it");
      const pk = this.layerGroup(f, "parking");
      const wt = this.layerGroup(f, "water");

      // vertical water riser + power riser (every floor)
      this.add(f, wt, new THREE.CylinderGeometry(0.1, 0.1, H, 10), WHITE, [-w / 2 + 0.7, H / 2, -d / 2 + 0.7], 0.9);
      this.add(f, pw, new THREE.BoxGeometry(0.22, H, 0.22), GREEN, [w / 2 - 0.7, H / 2, -d / 2 + 0.7], 0.9, GREEN);

      // security: ceiling cameras in the 4 corners
      for (const [cx, cz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]] as const) {
        const cam = this.add(f, sc, new THREE.ConeGeometry(0.14, 0.32, 8), PURPLE, [cx * (w / 2 - 0.45), H - 0.28, cz * (d / 2 - 0.45)], 1, PURPLE);
        cam.rotation.x = Math.PI;
      }

      if (fl.id === "B1") {
        // parking cars
        const cols = [WHITE, GREEN, PURPLE, 0x9fbfb0];
        for (let i = 0; i < 18; i++) {
          const cx = -w / 2 + 1.1 + (i % 9) * 1.35;
          const cz = i < 9 ? -d / 2 + 1.3 : d / 2 - 1.3;
          if (r() < 0.22) continue;
          this.add(f, pk, new THREE.BoxGeometry(0.62, 0.34, 1.15), cols[Math.floor(r() * cols.length)], [cx, 0.22, cz], 0.95);
        }
        // transformers + pump tanks
        this.add(f, pw, new THREE.BoxGeometry(1.2, 0.7, 0.9), GREEN, [3.5, 0.45, -2.5], 0.9, GREEN);
        this.add(f, pw, new THREE.BoxGeometry(1.2, 0.7, 0.9), GREEN, [5.0, 0.45, -2.5], 0.9, GREEN);
        this.add(f, wt, new THREE.CylinderGeometry(0.6, 0.6, 0.75, 20), WHITE, [-4.5, 0.45, -2.4], 0.9);
        this.add(f, wt, new THREE.CylinderGeometry(0.6, 0.6, 0.75, 20), WHITE, [-3.0, 0.45, -2.4], 0.9);
      }
      if (fl.id === "GF") {
        // lobby doors / turnstiles
        for (let i = 0; i < 6; i++) this.add(f, sc, new THREE.BoxGeometry(0.12, 0.6, 0.5), PURPLE, [-1.5 + i * 0.6, 0.35, d / 2 - 1.2], 1, PURPLE);
        this.add(f, pw, new THREE.BoxGeometry(1.4, 0.7, 0.6), GREEN, [-4.4, 0.45, 2.0], 0.9, GREEN); // UPS room
      }
      if (fl.id === "L1") {
        for (let row = 0; row < 3; row++) for (let i = 0; i < 7; i++) this.add(f, it, new THREE.BoxGeometry(0.34, 0.8, 0.55), GREEN, [-2.2 + i * 0.55, 0.45, -1.2 + row * 1.3], 0.95, i === 5 && row === 1 ? RED : GREEN);
        this.add(f, hv, new THREE.BoxGeometry(1.2, 0.7, 0.7), WHITE, [-4.2, 0.45, 0], 0.9);
      }
      if (idx >= 2 && idx <= 6) {
        for (const z of [-1.6, 1.6]) this.add(f, hv, new THREE.BoxGeometry(w - 2.4, 0.1, 0.26), WHITE, [0, H - 0.22, z], 0.9);
        if (fl.id !== "L1") {
          for (let i = 0; i < 8; i++) this.add(f, group, new THREE.BoxGeometry(0.7, 0.18, 0.4), WHITE, [-4 + i * 1.1, 0.3, i % 2 ? 1.0 : -1.0], 0.35);
          this.add(f, pw, new THREE.BoxGeometry(w - 2, 0.05, 0.14), GREEN, [0, H - 0.1, 0], 0.9, GREEN);
        }
      }
      if (fl.id === "RF") {
        for (let i = 0; i < 3; i++) this.add(f, hv, new THREE.CylinderGeometry(0.5, 0.5, 0.5, 16), WHITE, [-3.2 + i * 1.3, 0.35, -1.4], 0.95);
        for (let i = 0; i < 5; i++) {
          const p = this.add(f, pw, new THREE.BoxGeometry(1.6, 0.05, 0.9), 0x16385a, [1.2 + (i % 3) * 1.8 - (i > 2 ? 0.9 : 0), 0.35, i > 2 ? 1.3 : -0.5], 1, 0x1c3d5a);
          p.rotation.x = -0.28;
        }
      }
      this.floors.push(f);
    });

    // alarm hotspots
    HOTSPOTS.forEach((h) => {
      const f = this.floors.find((x) => x.id === h.floor)!;
      const tex = this.dotTexture();
      const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false }));
      sprite.scale.set(0.9, 0.9, 1);
      sprite.position.set(...h.pos);
      sprite.userData.hotspot = h.id;
      sprite.renderOrder = 10;
      f.group.add(sprite);
      const tag = document.createElement("div");
      tag.className = "twin-tag";
      tag.textContent = h.label;
      this.el.appendChild(tag);
      this.hot.push({ h, sprite, tag });
    });
    this.applyState();
  }

  /* ───────── façade: curved blue glass, stone bands and piers ───────── */
  private outline(w: number, d: number, r: number): THREE.Shape {
    // shape y maps to world -z, so the curved corner (front right) sits at y = -d/2
    const sh = new THREE.Shape();
    sh.moveTo(-w / 2, d / 2);
    sh.lineTo(-w / 2, -d / 2);
    sh.lineTo(w / 2 - r, -d / 2);
    sh.absarc(w / 2 - r, -d / 2 + r, r, -Math.PI / 2, 0, false);
    sh.lineTo(w / 2, d / 2);
    sh.closePath();
    return sh;
  }

  private facade(f: FloorObj, group: THREE.Group, w: number, d: number) {
    const gm = new THREE.MeshStandardMaterial({ color: GLASS, transparent: true, opacity: 0.34, roughness: 0.12, metalness: 0.35, emissive: 0x123a6e, emissiveIntensity: 0.35, depthWrite: false, side: THREE.DoubleSide });
    const geo = new THREE.ExtrudeGeometry(this.outline(w, d, CURVE), { depth: H - 0.12, bevelEnabled: false, curveSegments: 18 });
    geo.rotateX(-Math.PI / 2);
    const shell = new THREE.Mesh(geo, gm);
    shell.position.y = 0.06;
    shell.userData.floor = f.id;
    group.add(shell);
    f.mats.push({ m: gm, base: 0.34 });

    // thin mullion lines (curve segments + straight front)
    const lm = new THREE.LineBasicMaterial({ color: 0xbfe0ff, transparent: true, opacity: 0.8 });
    const lines = new THREE.LineSegments(new THREE.EdgesGeometry(geo, 1), lm);
    lines.position.y = 0.06;
    group.add(lines);
    f.mats.push({ m: lm as unknown as Mat["m"], base: 0.8 });
    const pts: number[] = [];
    for (let x = -w / 2 + 2.6; x < w / 2 - CURVE; x += 0.9) pts.push(x, 0.06, d / 2, x, H - 0.06, d / 2);
    const ml = new THREE.LineSegments(new THREE.BufferGeometry().setAttribute("position", new THREE.Float32BufferAttribute(pts, 3)), lm);
    group.add(ml);

    // stone floor band (grey ring) – the horizontal stripes seen on the real building
    const ring = this.outline(w + 0.18, d + 0.18, CURVE + 0.09);
    ring.holes.push(this.outline(w - 0.2, d - 0.2, CURVE - 0.1));
    const bg = new THREE.ExtrudeGeometry(ring, { depth: 0.16, bevelEnabled: false, curveSegments: 18 });
    bg.rotateX(-Math.PI / 2);
    const band = this.add(f, group, bg, STONE, [0, H - 0.2, 0], 0.97);
    band.userData.floor = f.id;

    // stone piers with narrow glass slits on the left end, back wall and front-left wing
    const slit = 0x1d4f8c;
    for (let z = -d / 2 + 0.5; z < d / 2 - 0.4; z += 2.4) this.add(f, group, new THREE.BoxGeometry(0.16, H - 0.14, 1.5), STONE, [-w / 2, H / 2, z], 0.96);
    for (let x = -w / 2 + 0.5; x < w / 2 - CURVE; x += 2.4) this.add(f, group, new THREE.BoxGeometry(1.5, H - 0.14, 0.16), STONE, [x, H / 2, -d / 2], 0.96);
    this.add(f, group, new THREE.BoxGeometry(2.4, H - 0.14, 0.16), STONE, [-w / 2 + 1.3, H / 2, d / 2], 0.96);
    this.add(f, group, new THREE.BoxGeometry(0.05, H - 0.3, 0.5), slit, [-w / 2 - 0.09, H / 2, 0], 0.9);
    this.add(f, group, new THREE.BoxGeometry(0.4, H - 0.3, 0.05), slit, [-w / 2 + 1.3, H / 2, d / 2 + 0.09], 0.9);
  }

  /* ───────── surroundings: ground, lawn, car park, solar street lamps, glass annex ───────── */
  private buildScenery() {
    const S = this.scenery;
    const flat = (w: number, d: number, color: number, x: number, z: number, y: number) => {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d), new THREE.MeshStandardMaterial({ color, roughness: 0.95, metalness: 0 }));
      m.rotation.x = -Math.PI / 2; m.position.set(x, y, z); S.add(m); return m;
    };
    const box = (w: number, h: number, d: number, color: number, x: number, y: number, z: number, opts: Partial<THREE.MeshStandardMaterialParameters> = {}) => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), new THREE.MeshStandardMaterial({ color, roughness: 0.6, metalness: 0.1, ...opts }));
      m.position.set(x, y, z); S.add(m); return m;
    };
    flat(500, 500, 0x9a968c, 0, 0, -0.06);               // sand / stone ground
    flat(34, 22, 0xb9b4a8, 0, 3, -0.04);                   // paved plaza
    flat(9, 5.5, 0x3f8f3b, 11.5, 8.5, -0.02);              // lawn (right front)
    flat(7, 4.5, 0x3f8f3b, -12, 9, -0.02);                 // lawn (left front)
    flat(30, 7.5, 0x30343b, 0, 17, -0.02);                 // car park asphalt
    for (let i = -6; i <= 6; i++) flat(0.07, 2.6, 0xe9c43a, i * 2.2, 17, -0.01).rotation.z = 0; // yellow bay lines
    // cars
    const r = rng(11);
    const paint = [0x20242a, 0x8a8e94, 0xe8eaed, 0x1d2b3d, 0x5a1f1f];
    for (let i = -6; i <= 5; i++) {
      if (r() < 0.3) continue;
      const cx = i * 2.2 + 1.1; const cz = r() < 0.5 ? 15.9 : 18.1;
      const c = paint[Math.floor(r() * paint.length)];
      box(1.0, 0.34, 1.9, c, cx, 0.24, cz);
      box(0.9, 0.26, 1.0, 0x16202c, cx, 0.54, cz - 0.1, { metalness: 0.5, roughness: 0.15 });
    }
    // solar street lamps (pole, T-arm, tilted solar panel)
    const lamp = (x: number, z: number) => {
      const g = new THREE.Group();
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.05, 2.2, 8), new THREE.MeshStandardMaterial({ color: 0xdfe3e8, roughness: 0.4, metalness: 0.4 }));
      pole.position.y = 1.1; g.add(pole);
      for (const sgn of [-1, 1]) {
        const arm = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.03, 0.03), pole.material);
        arm.position.set(sgn * 0.3, 2.0, 0); arm.rotation.z = sgn * 0.22; g.add(arm);
        const head = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.04, 0.09), new THREE.MeshStandardMaterial({ color: 0xf5f7fa, emissive: 0xfff2c0, emissiveIntensity: 0.4 }));
        head.position.set(sgn * 0.62, 1.93, 0); g.add(head);
      }
      const panel = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.025, 0.42), new THREE.MeshStandardMaterial({ color: 0xe6ecf2, roughness: 0.35, metalness: 0.3 }));
      panel.position.y = 2.3; panel.rotation.x = -0.32; g.add(panel);
      const cells = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.028, 0.34), new THREE.MeshStandardMaterial({ color: 0x24477a, roughness: 0.25, metalness: 0.5 }));
      cells.position.copy(panel.position); cells.position.y += 0.004; cells.rotation.x = -0.32; g.add(cells);
      g.position.set(x, 0, z); g.scale.setScalar(1.35); S.add(g);
    };
    for (const x of [-12, -7.5, -3, 3, 7.5]) lamp(x, 8.4);
    for (const [x, z] of [[9, 4], [-9, 6.5], [13.5, 11], [-14, 12.5]]) lamp(x, z);
    // glass annex (left) with the grey bridge canopy and the round stone tower behind it
    box(5.4, 8.2, 6.2, 0x2f66a8, -13.2, 4.1, 1.5, { metalness: 0.45, roughness: 0.15, emissive: 0x0f2f5e, emissiveIntensity: 0.4 });
    box(5.6, 0.14, 6.4, STEEL, -13.2, 8.3, 1.5);
    for (const z of [-1.2, 4.2]) { const c = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 8.8, 14), new THREE.MeshStandardMaterial({ color: 0x8a92a0, metalness: 0.5, roughness: 0.3 })); c.position.set(-10.2, 4.4, z); S.add(c); }
    const tower = new THREE.Mesh(new THREE.CylinderGeometry(1.7, 1.7, 5.2, 28), new THREE.MeshStandardMaterial({ color: STONE, roughness: 0.9 }));
    tower.position.set(-12, 2.6, -4.2); S.add(tower);
    box(7.3, 0.16, 4.2, STEEL, -12.25, 8.9, 1.5);             // canopy bridge from the main roof to the annex
  }

  private dotTexture(): THREE.Texture {
    const c = document.createElement("canvas");
    c.width = c.height = 128;
    const g = c.getContext("2d")!;
    g.beginPath(); g.arc(64, 64, 52, 0, Math.PI * 2); g.strokeStyle = "rgba(239,75,91,.55)"; g.lineWidth = 5; g.stroke();
    g.beginPath(); g.arc(64, 64, 22, 0, Math.PI * 2); g.fillStyle = "#ef4b5b"; g.fill();
    g.beginPath(); g.arc(64, 64, 22, 0, Math.PI * 2); g.strokeStyle = "#fff"; g.lineWidth = 4; g.stroke();
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
  }

  /* ───────── public controls ───────── */
  setExplode(on: boolean) { this.explodeGoal = on ? 1 : 0; }
  setSpin(on: boolean) { this.spinWanted = on; this.lastTouch = 0; }
  setLayer(l: Layer) { this.layer = l; this.applyState(); }
  setFloor(id: FloorId | null) {
    this.selected = id;
    this.applyState();
    if (this.mode === "2d") { if (id) this.flyTop(); else this.setMode("3d"); return; }
    if (id) this.frameFloor(id);
    else this.resetView();
  }
  private frameFloor(id: FloorId) {
    const f = this.floors.find((x) => x.id === id);
    if (!f) return;
    const y = f.idx * H + this.explodeGoal * f.idx * 1.0;
    const target = new THREE.Vector3(0, y + 0.45, 0);
    const pos = target.clone().add(new THREE.Vector3(0.56, 0.4, 0.64).normalize().multiplyScalar(11));
    this.goal = { pos, target };
  }
  setMode(m: Mode) {
    this.mode = m;
    this.controls.enableRotate = m === "3d";
    this.applyState();
    if (m === "2d") { if (!this.selected) this.selected = "L1"; this.applyState(); this.flyTop(); }
    else this.resetView();
  }
  getSelected() { return this.selected; }
  /** developer readout used by tests */
  debug() { return { rotating: this.controls.autoRotate, azimuth: +this.controls.getAzimuthalAngle().toFixed(3), flying: !!this.goal, mode: this.mode, floor: this.selected }; }
  /** Camera spot that always shows the whole building, whatever the window shape. */
  private homePos(): THREE.Vector3 {
    const a = this.camera.aspect || 1.6;
    const d = 31 * Math.max(1, 1.5 / a);
    return new THREE.Vector3(0.56, 0.4, 0.64).normalize().multiplyScalar(d).add(new THREE.Vector3(0, 3.9, 0));
  }
  resetView() {
    this.mode = "3d";
    this.controls.enableRotate = true;
    this.userMoved = false;
    this.goal = { pos: this.homePos(), target: new THREE.Vector3(0, 3.9 + this.explodeGoal * 3.5, 0) };
  }
  zoom(k: number) {
    const dir = this.camera.position.clone().sub(this.controls.target).multiplyScalar(k);
    this.goal = { pos: this.controls.target.clone().add(dir), target: this.controls.target.clone() };
  }
  focus(id: string) {
    const h = HOTSPOTS.find((x) => x.id === id);
    if (!h) return;
    this.selected = h.floor;
    if (this.mode === "2d") this.setMode("3d");
    this.applyState();
    const f = this.floors.find((x) => x.id === h.floor)!;
    const y = f.idx * H + this.explode * f.idx * 1.0;
    const target = new THREE.Vector3(h.pos[0] * 0.5, y + 0.5, h.pos[2] * 0.5);
    this.goal = { pos: new THREE.Vector3(target.x + 8, target.y + 6, target.z + 9), target };
  }
  private flyTop() {
    const f = this.floors.find((x) => x.id === this.selected);
    const y = f ? f.idx * H + this.explode * f.idx * 1.0 : 0;
    this.goal = { pos: new THREE.Vector3(0.001, y + 21, 0.001), target: new THREE.Vector3(0, y, 0) };
  }

  private applyState() {
    this.scenery.visible = this.selected === null && this.mode === "3d";
    const alarmsOnly = this.layer === "alarms";
    this.floors.forEach((f) => {
      const isSel = this.selected === f.id;
      // choosing a floor removes all the other floors from the picture
      f.group.visible = this.selected === null || isSel;
      f.mats.forEach((x) => { x.m.opacity = x.base * (alarmsOnly ? 0.55 : 1); x.m.transparent = true; });
      f.layers.forEach((g, name) => { g.visible = !alarmsOnly && (this.layer === "all" || this.layer === name); });
    });
    this.hot.forEach(({ h, sprite, tag }) => {
      const show = this.mode === "3d" ? !this.selected || this.selected === h.floor || alarmsOnly : this.selected === h.floor;
      sprite.visible = show;
      tag.dataset.on = show ? "1" : "0";
    });
  }

  private pick(e: PointerEvent) {
    const rect = this.renderer.domElement.getBoundingClientRect();
    const v = new THREE.Vector2(((e.clientX - rect.left) / rect.width) * 2 - 1, -((e.clientY - rect.top) / rect.height) * 2 + 1);
    this.ray.setFromCamera(v, this.camera);
    const sprites = this.hot.filter((x) => x.sprite.visible).map((x) => x.sprite);
    const hs = this.ray.intersectObjects(sprites, false);
    if (hs.length) { this.onPick({ type: "hotspot", id: hs[0].object.userData.hotspot }); return; }
    const meshes = this.floors.filter((f) => f.group.visible).map((f) => f.slab);
    const shells = this.floors.flatMap((f) => (f.group.visible ? f.group.children.filter((c) => c.userData.floor) : []));
    const fl = this.ray.intersectObjects([...meshes, ...shells], false);
    if (fl.length) this.onPick({ type: "floor", id: fl[0].object.userData.floor });
  }

  private resize() {
    const w = this.el.clientWidth;
    const h = this.el.clientHeight;
    if (w < 2 || h < 2) return;
    this.renderer.setSize(w, h, false);
    this.renderer.domElement.style.width = "100%";
    this.renderer.domElement.style.height = "100%";
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    if (!this.userMoved && this.mode === "3d" && !this.goal) this.camera.position.copy(this.homePos());
  }

  private loop = () => {
    if (this.disposed) return;
    this.raf = requestAnimationFrame(this.loop);
    if (this.el.clientWidth < 2) return; // tab hidden
    if (document.documentElement.dataset.cover === "1") return; // cover video is showing
    const t = (performance.now() - this.t0) / 1000;

    // explode animation
    this.explode += (this.explodeGoal - this.explode) * 0.08;
    this.floors.forEach((f) => (f.group.position.y = f.idx * H + this.explode * f.idx * 1.0));
    if (this.goal) {
      this.camera.position.lerp(this.goal.pos, 0.07);
      this.controls.target.lerp(this.goal.target, 0.07);
      if (this.camera.position.distanceTo(this.goal.pos) < 0.05) this.goal = null;
    } else if (Math.abs(this.explodeGoal - this.explode) > 0.002 && this.mode === "3d") {
      this.controls.target.y = 3.6 + this.explode * 3.5;
    }
    const idle = !this.dragging && performance.now() - this.lastTouch > 1200;
    this.controls.autoRotate = this.spinWanted && this.mode === "3d" && !this.goal && idle;
    this.controls.update();

    // hotspot pulse + labels (labels are nudged apart so none covers another)
    const w = this.el.clientWidth;
    const hgt = this.el.clientHeight;
    const shown: { tag: HTMLDivElement; x: number; y: number }[] = [];
    this.hot.forEach(({ sprite, tag }) => {
      const s = 0.85 + Math.sin(t * 3 + sprite.id) * 0.12;
      sprite.scale.set(s, s, 1);
      if (!sprite.visible) { tag.style.opacity = "0"; return; }
      const p = sprite.getWorldPosition(new THREE.Vector3()).project(this.camera);
      if (p.z >= 1) { tag.style.opacity = "0"; return; }
      shown.push({ tag, x: (p.x * 0.5 + 0.5) * w + 14, y: (-p.y * 0.5 + 0.5) * hgt - 11 });
    });
    shown.sort((a, b) => a.y - b.y);
    const placed: { x: number; y: number; w: number }[] = [];
    shown.forEach((it) => {
      let tw = this.tagW.get(it.tag);
      if (!tw) { tw = it.tag.offsetWidth || 160; this.tagW.set(it.tag, tw); }
      let y = it.y;
      for (let k = 0; k < 10; k++) {
        const hit = placed.find((q) => it.x < q.x + q.w + 4 && q.x < it.x + tw + 4 && Math.abs(y - q.y) < 22);
        if (!hit) break;
        y = hit.y + 24;
      }
      const x = Math.min(it.x, Math.max(4, w - tw - 4));
      placed.push({ x, y, w: tw });
      it.tag.style.opacity = "1";
      it.tag.style.transform = `translate(${x}px, ${Math.min(y, hgt - 30)}px)`;
    });
    this.renderer.render(this.scene, this.camera);
  };

  dispose() {
    this.disposed = true;
    cancelAnimationFrame(this.raf);
    this.ro.disconnect();
    this.controls.dispose();
    this.hot.forEach((x) => x.tag.remove());
    this.scene.traverse((o) => {
      const m = o as THREE.Mesh;
      m.geometry?.dispose?.();
      const mat = m.material as THREE.Material | THREE.Material[] | undefined;
      if (Array.isArray(mat)) mat.forEach((x) => x.dispose());
      else mat?.dispose?.();
    });
    this.renderer.dispose();
    this.renderer.forceContextLoss();
    this.renderer.domElement.remove();
  }
}
