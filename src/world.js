// The live 3D companions. Each `.mark` in the page is a spot where one pet stands:
// the bottom edge of the mark is the ground, its height is the pet's height.
import {
  AmbientLight, AnimationMixer, CanvasTexture, Color, DirectionalLight, Group, HemisphereLight, LoopOnce,
  LoopRepeat, MathUtils, Matrix4, Mesh, MeshBasicMaterial, PMREMGenerator, PerspectiveCamera, PlaneGeometry, PointLight,
  Quaternion, Scene, Skeleton, SkinnedMesh, SRGBColorSpace, Vector3, WebGLRenderer,
} from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";
import { MeshoptDecoder } from "three/addons/libs/meshopt_decoder.module.js";
import { clone } from "three/addons/utils/SkeletonUtils.js";

const FOV = 20, TILT = 0.17, PAD = 0.14;
const TALL = { Miso: 0.69, Lumi: 0.66 };            // standing height in model units
const NECK = { Miso: [0, 0.229, 0.084], Lumi: [0, 0.19, 0.07] };   // the app's own joints
const HEAD_BONES = [3, 4, 5, 6, 7, 8];
const FIDGETS = ["headTilt", "lookAround", "bigStretch", "washFace", "yawn", "wiggle"];
const PATS = ["nuzzle", "hop", "headTilt", "wiggle", "pawWave", "twirlJump", "sneeze", "shakeOff", "spin", "highFive", "playBow", "beg"];
const CALM = ["nuzzle", "headTilt"];
// What they do when somebody is about to take them home.
const JOY = ["twirlJump", "hop", "spin", "dance", "hop", "beg"], AIR = new Set(["twirlJump", "hop"]);
// Cut short, a turn would snap back and a meal would never end, so these always finish.
const WHOLE = new Set(["twirlJump", "spin", "eat", "drink"]);

const damp = (a, b, rate, dt) => a + (b - a) * (1 - Math.exp(-rate * dt));
const clamp = MathUtils.clamp;
const pick = (list) => list[Math.floor(Math.random() * list.length)];

export async function start({ canvas, still, walk, onReady }) {
  const gl = new WebGLRenderer({ canvas, alpha: true, antialias: true, powerPreference: "high-performance" });
  gl.outputColorSpace = SRGBColorSpace;
  gl.setClearColor(0, 0);
  const scene = new Scene(), camera = new PerspectiveCamera(FOV, 1, 10, 20000);

  // ---- light: a low morning sun that turns into a moon further down the page
  const sun = new DirectionalLight(0xfff0d2, 2.6), fill = new HemisphereLight(0xe4f4ff, 0xd9b27c, 1.55), base = new AmbientLight(0xffffff, 0.25);
  sun.position.set(-0.75, 1.1, 1);
  scene.add(sun, sun.target, fill, base);
  const lamp = new PointLight(0xffa64d, 0, 0, 0);
  scene.add(lamp);
  const MOOD = {
    day: { sun: 0xfff0d2, sunUp: 2.6, sky: 0xe4f4ff, earth: 0xc99a62, fill: 1.35, lamp: 0, rim: 0xfff2c4, rimUp: 0.55 },
    dusk: { sun: 0xffd0a0, sunUp: 2.3, sky: 0xffd9cf, earth: 0xb87a86, fill: 1.35, lamp: 0, rim: 0xffb98a, rimUp: 0.8 },
    night: { sun: 0xa9b8ff, sunUp: 0.9, sky: 0x8f97e0, earth: 0x6a4a66, fill: 0.95, lamp: 2.4, rim: 0xffb066, rimUp: 0.7 },
  };
  for (const m of Object.values(MOOD)) for (const k of ["sun", "sky", "earth", "rim"]) m[k] = new Color(m[k]);
  const rim = { value: new Color(0xfff2c4) };
  let mood = "day";
  function light(dt, instantly) {
    const m = MOOD[mood], k = instantly ? 1 : 1 - Math.exp(-3 * dt);
    sun.color.lerp(m.sun, k); sun.intensity += (m.sunUp - sun.intensity) * k;
    fill.color.lerp(m.sky, k); fill.groundColor.lerp(m.earth, k); fill.intensity += (m.fill - fill.intensity) * k;
    lamp.intensity += (m.lamp - lamp.intensity) * k;
    rim.value.lerp(new Color().copy(m.rim).multiplyScalar(m.rimUp), k);
  }
  light(0, true);

  const pmrem = new PMREMGenerator(gl);
  const room = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  pmrem.dispose();

  // Fur gets a soft lit edge, the way light catches short fuzz.
  function groom(mat) {
    if (mat.userData.groomed) return mat;
    mat.userData.groomed = true;
    mat.envMap = room;
    mat.envMapIntensity = mat.name === "wet" ? 1.1 : mat.name === "metal" ? 1 : mat.name === "glaze" || mat.name === "water" || mat.name === "glass" ? 0.6 : 0.18;
    if (mat.name === "wet") mat.roughness = 0.12;
    if (mat.name === "glass") { mat.transparent = true; mat.opacity = 0.55; }
    if (mat.name === "fur" || mat.name === "cloth" || mat.name === "satin" || mat.name === "glow") {
      mat.onBeforeCompile = (s) => {
        s.uniforms.uRim = rim;
        s.fragmentShader = s.fragmentShader.replace("#include <common>", "#include <common>\nuniform vec3 uRim;")
          .replace("#include <opaque_fragment>", "float fuzz = pow(1.0 - clamp(dot(normalize(normal), normalize(vViewPosition)), 0.0, 1.0), 2.6);\noutgoingLight += (diffuseColor.rgb * 0.75 + 0.12) * uRim * fuzz;\n#include <opaque_fragment>");
      };
    }
    return mat;
  }

  // ---- soft contact shadow
  const blot = document.createElement("canvas"); blot.width = blot.height = 128;
  const g2 = blot.getContext("2d"), ring = g2.createRadialGradient(64, 64, 4, 64, 64, 62);
  ring.addColorStop(0, "rgba(255,255,255,.62)"); ring.addColorStop(0.45, "rgba(255,255,255,.38)"); ring.addColorStop(1, "rgba(255,255,255,0)");
  g2.fillStyle = ring; g2.fillRect(0, 0, 128, 128);
  const blob = new CanvasTexture(blot), shades = {};
  // Each background has its own shadow color, so shadows never look muddy.
  const shadeFor = (hex = "#281208") => shades[hex] ??= new MeshBasicMaterial({ color: hex, map: blob, transparent: true, depthWrite: false });
  const disc = new PlaneGeometry(1, 1).rotateX(-Math.PI / 2);

  // ---- files
  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder), files = {};
  const load = (name) => files[name] ??= loader.loadAsync(`models/${name}.glb`).then((f) => {
    f.scene.traverse((o) => { if (o.isMesh) { o.frustumCulled = false; groom(o.material); } });
    return f;
  });

  const kits = {};
  async function kit(name) {
    if (kits[name]) return kits[name];
    const f = await load(name), clips = {}, blinks = {};
    for (const c of f.animations) {
      const lids = c.tracks.find((t) => t.name.endsWith(".morphTargetInfluences"));
      if (lids) { blinks[c.name] = lids.createInterpolant(); c.tracks = c.tracks.filter((t) => !t.name.endsWith(".morphTargetInfluences")); }
      clips[c.name] = c;
    }
    return kits[name] = { scene: f.scene, clips, blinks };
  }

  const v1 = new Vector3(), v2 = new Vector3(), q1 = new Quaternion(), q2 = new Quaternion(), UP = new Vector3(0, 1, 0), SIDE = new Vector3(1, 0, 0);
  const view = { w: 1, h: 1, tall: 1, pad: 0, dpr: 1 };
  const pointer = { x: null, y: null, t: -1e9 };

  class Actor {
    constructor(el, k) {
      const d = el.dataset;
      this.el = el; this.pet = d.pet; this.kit = k; this.loop = d.loop || "idle"; this.rest = MathUtils.degToRad(+(d.turn || 0));
      this.heading = this.rest; this.spin = 0; this.spinSpeed = 0; this.enters = d.enter; this.drive = d.drive; this.looks = d.look !== "0";
      this.fidgets = d.fidget !== "0"; this.size = +(d.size || 1);
      this.away = this.enters && !still ? 1 : 0; this.off = 0; this.arrived = !this.away; this.seen = false;
      this.stage = new Group(); this.stage.rotation.x = TILT; this.body = new Group(); this.stage.add(this.body);
      this.rig = clone(k.scene); this.body.add(this.rig);
      this.bones = []; this.skins = [];
      this.rig.traverse((o) => { const m = /^b(\d+)$/.exec(o.name); if (m) this.bones[+m[1]] = o; if (o.isSkinnedMesh) this.skins.push(o); });
      this.shade = shadeFor(d.shade); this.shadow = new Mesh(disc, this.shade); this.shadow.scale.set(0.62, 1, 0.5); this.shadow.position.set(0.03, 0.002, 0.02); this.shadow.renderOrder = -1;
      this.stage.add(this.shadow); scene.add(this.stage);
      this.bare = HEAD_BONES.map((i) => [i, { at: this.bones[i].position.clone(), turn: this.bones[i].quaternion.clone() }]);
      this.mixer = new AnimationMixer(this.rig); this.actions = {}; this.now = null;
      this.yaw = this.pitch = 0; this.blinkAt = 1 + Math.random() * 3; this.nextFidget = 5 + Math.random() * 6; this.clock = Math.random() * 10;
      this.worn = {}; this.pace = 0; this.roam = this.lean = this.bounce = 0; this.glad = false; this.route = null;
      this.mixer.addEventListener("finished", (e) => { if (e.action !== this.now) return; const then = this.onDone, next = this.queued; this.busy = false; this.onDone = this.queued = null; then?.();
        if (next && (next[1] || !this.busy)) this.act(...next); if (!this.busy) this.play(this.loop, 0.3); });
      this.dozes = this.asleep = d.doze === "1";
      this.play(this.away ? "run" : this.loop, 0);
      if (this.now) this.now.time = Math.random();
    }
    action(name) {
      return this.actions[name] ??= this.mixer.clipAction(this.kit.clips[name] || this.kit.clips.idle);
    }
    play(name, fade = 0.25, once = false) {
      const next = this.action(name);
      if (next === this.now && !once) return next;
      // A loop that is still fading out picks up where it was, so stopping and starting never jumps.
      if (once || !next.share) { next.reset(); next.share = next.share || 0; }
      next.setLoop(once ? LoopOnce : LoopRepeat, Infinity); next.clampWhenFinished = once; next.timeScale = name === "run" ? 1.5 : 1; next.play();
      this.fade = this.now ? fade : 0; this.now = next; this.clip = name; return next;
    }
    blend(dt) {
      const all = Object.values(this.actions), by = this.fade ? dt / this.fade : 1; let sum = 0;
      for (const a of all) { a.share = clamp((a.share || 0) + (a === this.now ? by : -by), 0, 1); sum += a.share; }
      for (const a of all) if (a.share || a === this.now) a.setEffectiveWeight(sum ? a.share / sum : 1); else if (a.isScheduled()) a.stop();
    }
    act(name, done) {
      if (!this.arrived || this.route || !this.kit.clips[name]) return false;
      if (this.busy && WHOLE.has(this.clip)) { if (done || !this.queued?.[1]) this.queued = [name, done]; return true; }
      const cut = this.onDone; this.busy = true; this.onDone = done; cut?.(); this.play(name, 0.22, true); this.nextFidget = this.clock + 7 + Math.random() * 7; return true;
    }
    pat() {
      if (this.asleep) { this.asleep = false; this.loop = "idle"; this.napAt = this.clock + 15; return this.act("bigStretch"); }
      if (this.dozes) this.napAt = this.clock + 12;
       const next = pick((still ? CALM : PATS).filter((x) => x !== this.lastPat)); if (this.act(next)) this.lastPat = next; return true;
    }
    // ---- super happy: one trick after another, a little closer to the button, until somebody calls it off
    cheer(on, lean = 0) {
      this.lean = on ? lean : 0;
      if (this.glad === on) return; this.glad = on;
      if (this.dozes) { this.napAt = this.clock + 12; if (on && this.asleep) { this.asleep = false; this.loop = "idle"; } }
      if (on) { this.home(); this.party(); }
    }
    party() {
      if (!this.arrived || this.serving || this.going) return;
      const next = pick((still ? CALM : JOY).filter((x) => x !== this.lastJoy)); this.lastJoy = next; this.act(next); if (this.clip === next && !still) this.now.timeScale = 1.3;
    }
    leap(speed = 1.5) { if (this.act("hop") && this.clip === "hop") this.now.timeScale = speed; }
    // ---- a little walk: stops are widths of the pet away from where it stands, and it always ends back home
    stroll(stops) {
      if (!this.arrived || this.serving || this.route || (this.busy && WHOLE.has(this.clip))) return Promise.resolve();
      return new Promise((done) => { const cut = this.onDone; this.onDone = null; cut?.(); this.route = [...stops, 0]; this.busy = true; this.onHome = done; this.play("walk", 0.25); this.now.timeScale = 1.8; });
    }
    home() { if (!this.route) return; this.route = null; this.busy = false; this.play(this.loop, 0.3); this.onHome?.(); this.onHome = null; }
    place(rect) {
      const s = rect.height / (TALL[this.pet] || 0.68) * this.size; this.s = s;
      this.stage.scale.setScalar(s);
      this.stage.position.set(rect.left + rect.width / 2 - view.w / 2 + this.off + this.roam, view.tall / 2 - (rect.bottom + view.pad), 0);
      this.x = rect.left + rect.width / 2 + this.roam; this.y = rect.top + rect.height * 0.35;
    }
    step(dt, rect, now) {
      this.clock += dt;
      if (this.away && !this.seen) {
        // First time in view: come running in from the nearer side.
        this.seen = true; const left = this.enters === "left"; this.off = left ? -(rect.left + rect.width * 1.1) : view.w - rect.left + rect.width * 0.1; this.start = this.off;
      }
      let want = this.rest;
      if (this.off) {
        const speed = Math.max(rect.height * 1.25, Math.abs(this.start) / 1.7), stepBy = speed * dt;
        want = this.off < 0 ? Math.PI * 0.42 : -Math.PI * 0.42;
        if (Math.abs(this.off) <= stepBy) { this.off = 0; this.arrived = true; this.away = 0; this.play(this.loop, 0.3); this.act(this.el.dataset.hello || "hello"); } else this.off -= Math.sign(this.off) * stepBy;
      }
      if (this.route) {
        const aim = this.route[0] * rect.width, gap = aim - this.roam, by = rect.height * 0.66 * dt;
        want = Math.sign(gap) * Math.PI * 0.4;
        if (Math.abs(gap) > by) this.roam += Math.sign(gap) * by; else { this.roam = aim; this.route.shift(); if (!this.route.length) this.home(); }
      } else this.roam = damp(this.roam, this.lean, 3.2, dt);
      if (this.drive === "walk") {
        // Scrolling is walking: the faster the page moves, the faster the paws go.
        // They take a moment to slow down, so the gaps between turns of a wheel are not stops.
        this.pace = damp(this.pace, walk.speed, Math.abs(walk.speed) > Math.abs(this.pace) ? 9 : 3, dt); const go = this.going = Math.abs(this.pace) > (this.going ? 0.03 : 0.07);
        if (Math.abs(walk.speed) > 0.02) this.way = Math.sign(walk.speed);
        want = (this.way || 1) > 0 ? Math.PI * 0.4 : -Math.PI * 0.4;
        if (!go) want = MathUtils.degToRad(50) * (this.way || 1);
        if (!this.busy) { this.play(go ? "walk" : "idle", 0.35); if (go) this.now.timeScale = clamp(Math.abs(this.pace) * 1.5, 0.7, 2.6); }
      }
      if (this.drive) {
        // Turn like something with weight: build up, then settle, never snap.
        const k = 6, pull = k * k * (want - this.heading) - 2 * k * (this.turning || 0); this.turning = (this.turning || 0) + pull * dt; this.heading += this.turning * dt;
      } else this.heading = damp(this.heading, want, this.off ? 16 : 7, dt);
      if (!this.held) { this.spin += this.spinSpeed * dt; this.spinSpeed = damp(this.spinSpeed, 0, 2.2, dt); if (Math.abs(this.spinSpeed) < 0.4 && this.settle) this.spin = damp(this.spin, Math.round(this.spin / (2 * Math.PI)) * 2 * Math.PI, 2.5, dt); }
      this.body.rotation.y = this.heading + this.spin;
      if (this.arrived && !this.busy && this.fidgets && !still && this.loop === "idle" && !this.drive && this.clock > this.nextFidget) this.act(pick(FIDGETS));
      if (this.glad && !this.busy && !still) this.party();
      if (this.dozes && !this.asleep && !this.glad && !this.busy && this.clock > this.napAt) { this.asleep = true; this.loop = "loaf"; this.play("loaf", 0.7); }
      // The mixer only writes poses that changed, so last frame's look has to come off first or it adds up.
      for (const [i, p] of this.bare) { this.bones[i].position.copy(p.at); this.bones[i].quaternion.copy(p.turn); }
      this.blend(dt); this.mixer.update(still ? dt * 0.6 : dt);
      for (const [i, p] of this.bare) { p.at.copy(this.bones[i].position); p.turn.copy(this.bones[i].quaternion); }
      if (this.clip === "loaf") {
        // Curled up: hold the middle of the move and just breathe.
        const mid = this.now.getClip().duration * 0.5; if (this.now.time > mid) this.now.time = mid;
      }
      const breath = this.clip === "loaf" ? Math.sin(this.clock * 1.7) * 0.011 : 0; this.body.scale.set(1 - breath * 0.5, 1 + breath, 1 - breath * 0.5);
      // Joy that stays on the ground still bounces.
      this.bounce = damp(this.bounce, this.glad && !still && !AIR.has(this.clip) ? 1 : 0, 6, dt); this.body.position.y = Math.abs(Math.sin(this.clock * 7.5)) * 0.05 * this.bounce;
      this.place(rect); this.watch(dt, now); this.blink(dt);
    }
    watch(dt, now) {
      // The head follows the pointer, turning about the neck on top of whatever the body does.
      let yaw = 0, pitch = 0;
      const free = this.looks && !this.busy && !this.off && this.clip !== "sleep" && this.clip !== "eat" && this.clip !== "drink" && this.clip !== "loaf";
      if (free) {
        const facing = this.body.rotation.y, turned = Math.atan2(Math.sin(facing), Math.cos(facing));
        if (pointer.x !== null && now - pointer.t < 4200) {
          yaw = Math.atan2(pointer.x - this.x, 420) - turned; pitch = Math.atan2(pointer.y - this.y, 620);
        } else yaw = -turned * 0.55;
        yaw = Math.abs(turned) > 1.7 ? 0 : clamp(yaw, -0.72, 0.72); pitch = clamp(pitch, -0.34, 0.3);
      }
      this.yaw = damp(this.yaw, yaw, 6, dt); this.pitch = damp(this.pitch, pitch, 6, dt);
      if (Math.abs(this.yaw) + Math.abs(this.pitch) < 0.002) return;
      const neck = this.bones[3], n = NECK[this.pet];
      v1.fromArray(n).applyQuaternion(neck.quaternion).add(neck.position);
      q1.setFromAxisAngle(UP, this.yaw).multiply(q2.setFromAxisAngle(SIDE, this.pitch));
      for (const i of HEAD_BONES) {
        const b = this.bones[i];
        b.position.copy(v2.copy(b.position).sub(v1).applyQuaternion(q1).add(v1)); b.quaternion.premultiply(q1);
      }
    }
    blink(dt) {
      let shut = this.kit.blinks[this.clip]?.evaluate(Math.min(this.now.time, this.now.getClip().duration))[0] || 0;
      if (this.asleep) { this.lids = damp(this.lids || 0, 1, 5, dt); shut = Math.max(shut, this.lids); } else if (this.lids) { this.lids = damp(this.lids, 0, 8, dt); if (this.lids < 0.01) this.lids = 0; shut = Math.max(shut, this.lids); }
      this.blinkAt -= dt;
      if (this.blinkAt < 0.16) { shut = Math.max(shut, Math.sin(clamp(1 - Math.max(0, this.blinkAt) / 0.16, 0, 1) * Math.PI)); if (this.blinkAt <= 0) this.blinkAt = Math.random() < 0.2 ? 0.3 : 2 + Math.random() * 3.6; }
      for (const m of this.skins) if (m.morphTargetInfluences) m.morphTargetInfluences[0] = shut;
    }
    face(degrees) { this.rest = MathUtils.degToRad(degrees); this.spin = 0; this.spinSpeed = 0; }
    async wear(id, on = true) {
      const slot = id.split(".")[0];
      if (this.worn[slot]) { for (const m of this.worn[slot].meshes) m.removeFromParent(); delete this.worn[slot]; }
      if (!on) return;
      const f = await load(`${this.pet}-wear`), src = [];
      const part = (o) => { for (; o; o = o.parent) if (o.userData.name === id) return true; return false; };
      f.scene.traverse((o) => { if (o.isSkinnedMesh && part(o)) src.push(o); });
      if (this.worn[slot]) for (const m of this.worn[slot].meshes) m.removeFromParent();
      const meshes = src.map((o) => {
        const m = new SkinnedMesh(o.geometry, o.material); m.frustumCulled = false;
        m.bind(new Skeleton(o.skeleton.bones.map((b) => this.bones[+b.name.slice(1).replace(/_\d+$/, "")]), o.skeleton.boneInverses), new Matrix4());
        this.rig.add(m); return m;
      });
      this.worn[slot] = { id, meshes };
    }
    // Bowls that are `hidden` only pop up when there is something in them.
    async dishes(hidden) {
      const f = await load("bowls"); if (this.bowls) return;
      this.bowls = {}; this.tidy = hidden; this.tray = hidden && this.x < view.w / 2 ? -1 : 1;   // pop-up bowls land on the side with more room
      for (const [i, kind] of ["Food", "Water"].entries()) {
        const g = new Group(), shell = find(f.scene, this.pet + kind), fillUp = find(f.scene, this.pet + kind + "Fill");
        const a = shell.clone(), b = fillUp.clone(), rise = new Group(); rise.position.y = 0.016; rise.add(b); g.add(a, rise);
        // Sizes and spacing are the app's own, in the pet's units.
        const pup = this.pet === "Miso";
        const wide = pup ? 1.22 : 1; g.scale.setScalar(hidden ? 0 : wide); g.visible = !hidden; g.position.set((i ? 1 : -1) * this.tray * (pup ? 0.15 : 0.131), 0.004, pup ? 0.374 : 0.327);
        const under = new Mesh(disc, this.shade); under.scale.set(0.34, 1, 0.3); under.position.y = -0.002; under.renderOrder = -1; g.add(under);
        this.stage.add(g); this.bowls[kind] = { group: g, wide, shown: hidden ? 0 : 1, show: hidden ? 0 : 1, fill: rise, level: 0, want: 0 };
        rise.visible = false;
      }
    }
    serve(kind) {
      // Fill the bowl, then lean in toward it and enjoy it.
      const b = this.bowls?.[kind]; if (!b || this.serving || this.route || !this.arrived) return false;
      this.serving = true; b.show = 1; b.want = 1; b.level = Math.max(b.level, 0.02); b.fill.visible = true;
      const clip = kind === "Food" ? "eat" : "drink", side = (kind === "Food" ? -1 : 1) * this.tray, back = this.rest;
      setTimeout(() => {
        this.rest = side * 0.36; this.stageShift = side * 0.04;
        this.act(clip, () => { this.rest = back; this.stageShift = 0; this.serving = false; this.act(kind === "Food" ? "celebrate" : "wiggle"); if (this.tidy) setTimeout(() => { if (!this.serving) b.show = 0; }, 700); this.onFed?.(); this.onFed = null; });
        setTimeout(() => { b.want = 0.3; }, 900);
      }, 420);
      return true;
    }
    async eat() {
      await this.dishes(true); if (!this.serve("Food")) return;
      return new Promise((done) => { this.onFed = done; });
    }
    fills(dt) {
      if (!this.bowls) return;
      this.shiftX = damp(this.shiftX || 0, this.stageShift || 0, 7, dt); this.body.position.set(this.shiftX, this.body.position.y, (this.serving && this.stageShift ? 0.06 : 0));
      for (const b of Object.values(this.bowls)) { b.level = damp(b.level, b.want, b.want > b.level ? 9 : 1.6, dt); b.fill.scale.set(1, Math.max(0.02, b.level), 1); b.fill.visible = b.level > 0.05;
        if (this.tidy) { b.speed = ((b.speed || 0) + (b.show - b.shown) * 260 * dt) * Math.exp(-15 * dt); b.shown = Math.max(0, b.shown + b.speed * dt); b.group.visible = b.shown > 0.02; b.group.scale.setScalar(b.wide * b.shown); } }
    }
  }
  const find = (root, name) => root.getObjectByName(name);

  // ---- size and the page-following canvas
  const ruler = document.createElement("div");
  ruler.style.cssText = "position:fixed;top:0;height:100lvh;width:0;visibility:hidden"; document.body.append(ruler);
  let maxDpr = Math.min(window.devicePixelRatio || 1, 2), slow = 0, quick = 0;
  function size() {
    view.w = document.documentElement.clientWidth; view.h = Math.max(ruler.offsetHeight, window.innerHeight); view.pad = Math.round(view.h * PAD); view.tall = view.h + view.pad * 2;
    view.dpr = maxDpr; gl.setPixelRatio(view.dpr); gl.setSize(view.w, view.tall, false); canvas.style.width = view.w + "px"; canvas.style.height = view.tall + "px";
    camera.aspect = view.w / view.tall; camera.position.z = view.tall / 2 / Math.tan(MathUtils.degToRad(FOV / 2)); camera.far = camera.position.z * 2; camera.near = camera.position.z * 0.3; camera.updateProjectionMatrix();
  }
  size();
  let lastW = view.w, lastH = view.h;
  addEventListener("resize", () => { const w = document.documentElement.clientWidth, h = Math.max(ruler.offsetHeight, innerHeight); if (w !== lastW || Math.abs(h - lastH) > 4) { lastW = w; lastH = h; size(); } });
  // While the walk is pinned the canvas is pinned too, so pets never swim against what they stand on.
  const hold = (pinned) => {
    const mode = pinned ? "fixed" : "absolute";
    if (canvas.style.position !== mode) canvas.style.position = mode;
    canvas.style.transform = `translate3d(0,${(pinned ? 0 : scrollY) - view.pad}px,0)`;
  };
  hold(false);

  addEventListener("pointermove", (e) => { pointer.x = e.clientX; pointer.y = e.clientY; pointer.t = performance.now(); }, { passive: true });
  addEventListener("pointerdown", (e) => { pointer.x = e.clientX; pointer.y = e.clientY; pointer.t = performance.now(); }, { passive: true });

  // ---- cast
  const actors = new Map(), waiting = [...document.querySelectorAll(".mark")];
  async function cast(el) { const k = await kit(el.dataset.pet); const a = new Actor(el, k); actors.set(el, a); if (el.dataset.bowls) await a.dishes(); if (el.dataset.wear) a.wear(el.dataset.wear); el.classList.add("live"); return a; }
  const near = (el, by) => { const r = el.getBoundingClientRect(); return r.bottom > -by && r.top < view.h + by; };

  let last = performance.now(), blank = false, frames = 0;
  function frame(now) {
    requestAnimationFrame(frame);
    if (document.hidden) { last = now; return; }
    const raw = (now - last) / 1000; last = now; const any = draw(Math.min(raw, 0.05), now);
    // Keep it smooth on slower machines by drawing fewer pixels, never fewer pets.
    if (any && ++frames > 40 && raw < 0.2) { if (raw > 0.024) { slow++; quick = 0; } else if (++quick > 90) slow = quick = 0; if (slow > 24 && maxDpr > 1) { maxDpr = Math.max(1, maxDpr - 0.35); slow = 0; size(); } }
  }
  function draw(dt, now) {
    // Actors join shortly before their section arrives.
    for (let i = waiting.length; i--;) if (near(waiting[i], view.h * 1.1)) cast(waiting.splice(i, 1)[0]);
    let any = 0, lit = null, best = 1e9;
    hold(walk.pinned);
    for (const [el, a] of actors) {
      const r = el.getBoundingClientRect(), on = r.height > 0 && r.bottom > -r.height * 0.4 && r.top < view.h + view.pad && r.width > 0;
      a.stage.visible = on;
      if (!on) continue;
      any++; a.step(dt, r, now); a.fills(dt);
      const far = Math.abs(r.top + r.height / 2 - view.h / 2); if (far < best) { best = far; lit = a; }
    }
    if (lit) { mood = lit.el.dataset.mood || "day"; lamp.position.set(lit.stage.position.x - lit.s * 0.9, lit.stage.position.y + lit.s * 1.1, lit.s * 0.8); }
    light(dt);
    if (any || !blank) { gl.render(scene, camera); blank = !any; }
    return any;
  }
  const first = waiting.filter((el) => near(el, view.h * 0.3));
  await Promise.all(first.map((el) => { waiting.splice(waiting.indexOf(el), 1); return cast(el); }));
  last = performance.now(); requestAnimationFrame(frame);
  onReady?.();

  return {
    actor: (el) => actors.get(el), actors, gl, view,
    advance(seconds) { for (let t = 0; t < seconds; t += 1 / 30) draw(1 / 30, performance.now()); },
    warm: () => Promise.all([load("Miso-wear"), load("Lumi-wear")]),
    async recast(el, pet) {
      const old = actors.get(el); if (old) { scene.remove(old.stage); actors.delete(el); }
      el.dataset.pet = pet; const a = await cast(el); a.settle = true; return a;
    },
    grip(el) {
      // Drag to turn the pet around, with a little glide after letting go.
      let id = null, x0 = 0, x = 0, t = 0, moved = 0;
      el.addEventListener("pointerdown", (e) => { const a = actors.get(el); if (!a) return; id = e.pointerId; x0 = x = e.clientX; t = e.timeStamp; moved = 0; a.held = true; a.settle = true; a.spinSpeed = 0; el.setPointerCapture(id); });
      el.addEventListener("pointermove", (e) => { const a = actors.get(el); if (id === null || !a) return; const dx = e.clientX - x; x = e.clientX; moved = Math.max(moved, Math.abs(x - x0)); a.spin += dx * 0.012; a.spinSpeed = clamp(dx * 0.012 / Math.max(0.008, (e.timeStamp - t) / 1000), -14, 14); t = e.timeStamp; });
      const drop = () => { const a = actors.get(el); id = null; if (a) a.held = false; el.dataset.dragged = moved > 6 ? "1" : ""; };
      el.addEventListener("pointerup", drop); el.addEventListener("pointercancel", drop);
    },
  };
}
