// The page itself: coins, the walk, the care buttons, the wardrobe. Nothing is stored and nothing is sent anywhere.
const $ = (q, from = document) => from.querySelector(q), $$ = (q, from = document) => [...from.querySelectorAll(q)];
const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const walk = { speed: 0, pinned: false, go: 0 };
let world = null;

// Safari 26.4 and later on a phone or tablet moves scroll animations in step with the finger, so the walk can glide there (see .glide in site.css).
const safari = navigator.userAgent.match(/Version\/(\d+)\.(\d+).* Safari\//);
if (safari && navigator.maxTouchPoints > 1 && +safari[1] + safari[2] / 100 >= 26.04 && CSS.supports("animation-timeline: view()")) document.documentElement.classList.add("glide");

// ---- coins: one for every few pixels walked for the first time
const purse = $(".purse"), count = $("[data-coins]");
let coins = 0, shown = 0, deepest = 0, hopT = 0;
function earn(n) { coins += n; if (n >= 20) { purse.classList.remove("hop"); void purse.offsetWidth; purse.classList.add("hop"); clearTimeout(hopT); hopT = setTimeout(() => purse.classList.remove("hop"), 1100); } label(); }
function shower(from, n = 8) {
  if (still) return;
  const a = from.getBoundingClientRect(), b = purse.getBoundingClientRect();
  for (let i = 0; i < n; i++) {
    const f = document.createElement("div"); f.className = "flyer"; f.innerHTML = '<i class="coin"></i>'; document.body.append(f);
    const x = a.left + a.width * (0.25 + Math.random() * 0.5), y = a.top + a.height * (0.3 + Math.random() * 0.4), x2 = b.left + 8, y2 = b.top + 4, lift = 60 + Math.random() * 120;
    f.animate([
      { transform: `translate(${x}px,${y}px) scale(.4)`, opacity: 0 },
      { transform: `translate(${x + (Math.random() - 0.5) * 160}px,${y - lift}px) scale(1.5)`, opacity: 1, offset: 0.35, easing: "cubic-bezier(.5,0,.8,.4)" },
      { transform: `translate(${x2}px,${y2}px) scale(.8)`, opacity: 1 },
    ], { duration: 900 + Math.random() * 300, delay: i * 55, fill: "backwards", easing: "cubic-bezier(.2,.7,.4,1)" }).finished.then(() => f.remove(), () => f.remove());
  }
}

// ---- hearts when somebody gets a pat
function hearts(x, y, n = 5) {
  for (let i = 0; i < (still ? 1 : n); i++) {
    const h = document.createElement("i"); h.className = "heart"; h.style.left = x + "px"; h.style.top = y + "px"; document.body.append(h);
    const dx = (Math.random() - 0.5) * 150, up = 90 + Math.random() * 110, tilt = (Math.random() - 0.5) * 50;
    h.animate([{ transform: "scale(.2)", opacity: 0 }, { transform: `translate(${dx * 0.5}px,${-up * 0.5}px) rotate(${tilt}deg) scale(${1 + Math.random() * 0.4})`, opacity: 1, offset: 0.3 }, { transform: `translate(${dx}px,${-up}px) rotate(${-tilt}deg) scale(.7)`, opacity: 0 }],
      { duration: 1000 + Math.random() * 500, delay: i * 60, fill: "both", easing: "cubic-bezier(.2,.8,.4,1)" }).finished.then(() => h.remove(), () => h.remove());
  }
}
const heartsOn = (el, n) => { const r = el.getBoundingClientRect(); hearts(r.left + r.width / 2, r.top + r.height * 0.25, n); };

for (const el of $$(".mark")) el.addEventListener("click", (e) => {
  if (el.dataset.dragged) { el.dataset.dragged = ""; return; }
  const a = world?.actor(el); if (a && !a.arrived) return;
  a?.pat(); e.clientX ? hearts(e.clientX, e.clientY) : heartsOn(el);
});

// ---- scroll: coins, the pinned walk, drifting plants
const path = $(".walk"), lanes = $$(".lane").map((el) => ({ el, rate: +el.dataset.rate })), tally = $("[data-tally]"), says = $$(".say"), drifts = $$("[data-drift]");
let lastGo = 0, lastSteps = -1, paid = false, lastY = scrollY, lastT = performance.now();
function steps(n) {
  if (n === lastSteps) return;
  const crossed = (x) => lastSteps < x && n >= x; if (crossed(50) || crossed(100)) { tally.classList.remove("pop"); void tally.offsetWidth; tally.classList.add("pop"); }
  lastSteps = n; tally.textContent = n;
  for (const s of says) s.classList.toggle("on", n >= +s.dataset.from && n < +s.dataset.to);
  if (n >= 100 && !paid) { paid = true; earn(100); shower(tally, 12); heartsOn($(".walk-miso"), 6); world?.actor($(".walk-miso"))?.act("celebrate"); }
}
function tick(now) {
  requestAnimationFrame(tick);
  const y = scrollY, vh = innerHeight, vw = document.documentElement.clientWidth, dt = Math.max(0.001, (now - lastT) / 1000); lastT = now;
  if (y > deepest) { const before = Math.floor(deepest / 18), after = Math.floor(y / 18); deepest = y; if (after > before) { coins += after - before; label(); } }
  if (shown !== coins) { const d = coins - shown; shown += Math.sign(d) * Math.max(1, Math.round(Math.abs(d) * 0.14)); count.textContent = shown; }
  const r = path.getBoundingClientRect(), room = r.height - vh;
  if (!still && r.top < vh && r.bottom > -200) {
    const go = clamp(-r.top / room, 0, 1);
    walk.pinned = r.top <= 0 && r.bottom >= vh; walk.go = go;
    const moved = (go - lastGo) / dt; lastGo = go;
    walk.speed += ((walk.pinned ? clamp(moved * 7.5, -1.9, 1.9) : 0) - walk.speed) * Math.min(1, dt * 10);
    const reach = go * vw * (vw < 821 ? 3.6 : 2.55);
    for (const l of lanes) l.el.style.transform = `translate3d(${-reach * l.rate}px,0,0)`;
    path.style.setProperty("--go", go.toFixed(4)); if (r.bottom > 0) steps(Math.min(100, Math.floor(go * 108)));
  } else { walk.pinned = false; walk.speed = 0; }
  if (!still && y < vh * 1.2 && y !== lastY) for (const d of drifts) d.style.transform = `translate3d(0,${y * +d.dataset.drift}px,0)`;
  lastY = y;
}
if (still) { const see = new IntersectionObserver(([e]) => { if (e.isIntersecting) { steps(100); see.disconnect(); } }, { threshold: 0.5 }); see.observe(path); }
else steps(0);
requestAnimationFrame(tick);

// ---- words rise in as they arrive
const rises = $$(".words > *, .closet h2, .closet .lead, .peg, .places h2, .places .lead, .cards li, .center > *, .cost .split > *, .desk .two > *").filter((el) => !el.classList.contains("mark"));
const risen = new IntersectionObserver((es) => { for (const e of es) if (e.isIntersecting) { e.target.classList.add("in"); risen.unobserve(e.target); setTimeout(() => e.target.classList.remove("rise", "in"), 1500); } }, { rootMargin: "0px 0px -8% 0px" });
for (const el of rises) { el.classList.add("rise"); el.style.setProperty("--wait", ([...el.parentElement.children].indexOf(el) % 6) * 0.05 + "s"); risen.observe(el); }

// ---- care
const miso = $(".care-miso"), told = $("[data-care]"), firsts = new Set();
const first = (k, n, from) => { if (firsts.has(k)) return false; firsts.add(k); earn(n); shower(from, 5); return true; };
for (const b of $$("[data-serve]")) b.addEventListener("click", () => {
  const kind = b.dataset.serve, a = world?.actor(miso);
  if (a && !a.serve(kind)) { told.textContent = "One thing at a time. Miso is still busy."; return; }
  if (kind === "Water") told.textContent = first("water", 50, b) ? "Cheers. That is 50 coins for you. Now have a real glass too." : "Another one. Miso is very hydrated.";
  else told.textContent = firsts.has("food") ? "Seconds. Nobody is counting." : (firsts.add("food"), "Dinner is served. It is gone already.");
});
$("[data-pat]").addEventListener("click", () => { world?.actor(miso)?.pat(); heartsOn(miso, 7); told.textContent = "Good puppy. The best, actually."; });

// ---- wardrobe
const model = $(".model"), pegs = $$(".peg"), shop = $("[data-shop]"), mine = new Set(), on = { Lumi: {}, Miso: {} };
// Wings and packs hide behind the head from the front, so the pet stands side-on to show them.
const FRONT = 16, SIDE = 92;
let who = "Lumi";
function label() {
  for (const p of pegs) {
    const id = p.dataset.item, price = +p.dataset.price, has = mine.has(id), worn = on[who][id.split(".")[0]] === id, e = p.lastElementChild;
    const say = has ? (worn ? "Take off" : "Put on") : String(price);
    if (e.dataset.say !== say) { e.dataset.say = say; e.textContent = ""; if (!has) { const c = document.createElement("i"); c.className = "coin"; e.append(c); } e.append(say); }
    p.classList.toggle("mine", has); p.classList.toggle("on", worn);
  }
}
for (const p of pegs) p.addEventListener("click", () => {
  const id = p.dataset.item, price = +p.dataset.price, slot = id.split(".")[0], name = $("span", p).textContent, a = world?.actor(model);
  if (!mine.has(id)) {
    if (coins < price) { p.classList.remove("no"); void p.offsetWidth; p.classList.add("no"); shop.textContent = `${price - coins} more coins for that one. Scroll on, every bit of the page pays.`; return; }
    coins -= price; mine.add(id); shop.textContent = `${name}: yours for the rest of this visit.`;
  }
  const off = on[who][slot] === id; if (off) delete on[who][slot]; else on[who][slot] = id;
  a?.wear(id, !off).then(() => { a.face(!off && slot === "back" ? SIDE : FRONT); if (!off) { a.act(still ? "headTilt" : slot === "back" ? "spin" : "hop"); heartsOn(model, 4); } });
  label();
});
for (const b of $$("[data-who]")) b.addEventListener("click", async () => {
  if (b.dataset.who === who) return;
  who = b.dataset.who; for (const x of $$("[data-who]")) x.setAttribute("aria-pressed", x === b);
  model.setAttribute("aria-label", `${who} the ${who === "Lumi" ? "kitten" : "puppy"} on a stand. Drag to turn, tap to pet.`); label();
  const a = await world?.recast(model, who); if (a) { for (const id of Object.values(on[who])) a.wear(id); if (on[who].back) a.face(SIDE); }
});
label();

// ---- places
const cards = $(".cards");
for (const b of $$("[data-go]")) b.addEventListener("click", () => cards.scrollBy({ left: +b.dataset.go * cards.firstElementChild.offsetWidth * 2.1, behavior: still ? "auto" : "smooth" }));
let grab = null;
cards.addEventListener("pointerdown", (e) => { if (e.pointerType === "mouse") { grab = { x: e.clientX, at: cards.scrollLeft }; cards.classList.add("drag"); } });
addEventListener("pointermove", (e) => { if (grab) cards.scrollLeft = grab.at - (e.clientX - grab.x); });
addEventListener("pointerup", () => { grab = null; cards.classList.remove("drag"); });

// ---- the phone plays only while it is on screen
const film = $("video"), hold = $("[data-video]");
let stopped = still;
const name = () => { hold.textContent = stopped ? "Play" : "Pause"; hold.setAttribute("aria-label", stopped ? "Play the video" : "Pause the video"); };
new IntersectionObserver(([e]) => { if (e.isIntersecting && !stopped) film.play().catch(() => { stopped = true; name(); }); else film.pause(); }, { threshold: 0.3 }).observe(film);
hold.addEventListener("click", () => { stopped = !stopped; stopped ? film.pause() : film.play(); name(); });
name();

// ---- fireflies
if (!still) { const jar = $(".flies"); for (let i = 0; i < 22; i++) { const f = document.createElement("i"); f.style.cssText = `left:${Math.random() * 100}%;top:${30 + Math.random() * 62}%;--t:${6 + Math.random() * 9}s;--dx:${(Math.random() - 0.5) * 220}px;--dy:${-30 - Math.random() * 140}px;--s:${0.6 + Math.random() * 1.1};animation-delay:-${Math.random() * 12}s`; jar.append(f); } }

// ---- browser chrome takes the color of the section on top: older browsers read the tag, newer Safari reads the page's own background
const tint = $('meta[name="theme-color"]');
const tints = new IntersectionObserver((es) => { for (const e of es) if (e.isIntersecting) tint.content = document.body.style.backgroundColor = e.target.dataset.theme; }, { rootMargin: "0px 0px -99% 0px" });
for (const s of $$("[data-theme]")) tints.observe(s);

// ---- the live pets, or their pictures where 3D is not available
function pictures() { $("#pets").remove(); for (const el of $$(".mark[data-still]")) { const i = new Image(); i.alt = ""; i.loading = "lazy"; i.src = `images/pets/${el.dataset.still}.webp`; el.append(i); } }
(async () => {
  try {
    const { start } = await import("./world.js");
    world = await start({ canvas: $("#pets"), still, walk });
    world.grip(model); if (location.hostname === "localhost") window.__world = world;
    const soon = new IntersectionObserver(([e]) => { if (e.isIntersecting) { soon.disconnect(); world.warm(); } }, { rootMargin: "100% 0px" }); soon.observe($(".closet"));
  } catch (e) { console.warn("3D pets are not available here, showing pictures.", e); pictures(); }
})();
