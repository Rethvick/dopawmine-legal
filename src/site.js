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
  meddled = true; a?.pat(); e.clientX ? hearts(e.clientX, e.clientY) : heartsOn(el);
});

// ---- the sign at the top: its three words are buttons, and both pets do what they say
const hero = $(".hero"), sign = $(".sign"), chips = $$("[data-do]"), stars = [$(".hero-miso"), $(".hero-lumi")], swing = { at: 0, by: 0 }, tried = new Set();
const actorOf = (el) => world?.actor(el), rest = (ms) => new Promise((r) => setTimeout(r, ms));
let meddled = false, doing = null, next = null;
// Where 3D is not available their pictures hop instead.
const hopPicture = (el) => el.firstElementChild?.animate([{ translate: "0 0" }, { translate: "0 -16%" }, { translate: "0 0" }], { duration: 520, easing: "ease-in-out" });
const leap = (el) => { const a = actorOf(el); a ? a.leap() : hopPicture(el); };
const DO = {
  walks: () => Promise.all(stars.map((el, i) => actorOf(el)?.stroll(i ? [0.55, -0.5] : [0.6, -0.55]) ?? hopPicture(el)?.finished)),
  eats: () => Promise.all(stars.map((el) => actorOf(el)?.eat() ?? hopPicture(el)?.finished)),
  plays: (chip) => volley($("img", chip)),
};
async function perform(word, asked) {
  if (doing) { if (asked) next = word; return; }
  const chip = chips.find((c) => c.dataset.do === word); doing = word; chip.classList.add("on"); swing.by += 14; tip.classList.toggle("shy", word === "eats");
  if (still) await rest(600); else await Promise.race([DO[word](chip), rest(9000)]);
  chip.classList.remove("on"); tip.classList.remove("shy"); doing = null; if (next) { const then = next; next = null; perform(then, true); }
}
for (const c of chips) c.addEventListener("click", () => {
  meddled = true; swing.by += 42;
  if (!tried.has(c)) { tried.add(c); earn(10); shower(c, 3); }
  if (still) for (const el of stars) actorOf(el)?.pat();
  perform(c.dataset.do, true);
});
// The ball drops off its word, goes from head to head and bounces away.
async function volley(from) {
  const ball = new Image(), o = hero.getBoundingClientRect(), f = from.getBoundingClientRect(); ball.src = "images/hero/ball.webp"; ball.alt = ""; ball.className = "toss"; hero.append(ball);
  const size = ball.offsetWidth || 50, g = innerHeight * 2.5, [m, l] = stars;
  const head = (el, x = 0) => { const r = el.getBoundingClientRect(); return [r.left - o.left + r.width * (0.5 + x), r.top - o.top - r.height * 0.08 - size / 2]; };
  const ground = Math.max(...stars.map((el) => el.getBoundingClientRect().bottom)) - o.top - size * 0.4, first = [f.left - o.left + f.width / 2, f.top - o.top + f.height / 2], lift = innerHeight * 0.13;
  const stops = [[first, 0, null], [head(m), lift * 0.35, m], [head(l), lift, l], [head(m, 0.08), lift * 1.15, m], [head(l, 0.05), lift, l], [[o.width * 0.5, ground], lift * 0.7, null], [[o.width * 0.2, ground], lift * 1.2, null], [[-size * 2, ground], lift * 0.7, null]];
  const frames = [], hits = []; let t = 0;
  for (let i = 1; i < stops.length; i++) {
    const [[x0, y0]] = stops[i - 1], [[x1, y1], up, who] = stops[i], top = Math.min(y0, y1) - up, a = Math.sqrt(2 * (y0 - top) / g), b = Math.sqrt(2 * (y1 - top) / g), n = 14;
    for (let k = i > 1 ? 1 : 0; k <= n; k++) { const u = (a + b) * k / n; frames.push({ at: t + u, x: x0 + (x1 - x0) * k / n, y: top + g * (u - a) ** 2 / 2 }); }
    t += a + b; if (who) hits.push([t, who]);
  }
  for (const [at, who] of hits) setTimeout(() => leap(who), Math.max(0, at - 0.58) * 1000);
  const play = ball.animate(frames.map((k) => ({ offset: Math.min(1, k.at / t), transform: `translate(${k.x - size / 2}px,${k.y - size / 2}px) rotate(${k.at * 260}deg)` })), { duration: t * 1000, easing: "linear" });
  from.style.visibility = "hidden"; await play.finished.catch(() => {}); ball.remove(); from.style.visibility = "";
  if (!glad) { actorOf(m)?.act("celebrate"); actorOf(l)?.act("wiggle"); }
}
// Left alone, the pets show what the words do, once.
async function demo() {
  if (still) return;
  for (let i = 0; i < 60 && !stars.every((el) => actorOf(el)?.arrived); i++) await rest(200);
  await rest(3200);
  for (const c of chips) { if (meddled || glad || document.hidden || scrollY > innerHeight * 0.5) return; await perform(c.dataset.do); await rest(1500); }
}
sign.addEventListener("pointermove", (e) => { swing.by = clamp(swing.by + e.movementX * 0.5, -60, 60); });

// ---- the download buttons: get close to one and every pet you can see goes wild
const doors = $$("[data-door]").map((el) => ({ el, toy: el.classList.contains("toy"), near: 0, perk: 0, rise: 0, tag: 0, sway: 0, beat: 0, px: 0, py: 0 }));
const mouse = { x: -1e4, y: -1e4, over: null }, tip = $(".tip"), tipSays = tip.textContent;
let glad = false, gladTill = 0, cheered = 0, heartAt = 0, settled = 0;
const last = doors.find((d) => d.el.closest(".night")), thumbs = matchMedia("(hover: none)");
const gapTo = (r, x, y) => Math.hypot(Math.max(r.left - x, 0, x - r.right), Math.max(r.top - y, 0, y - r.bottom));
addEventListener("pointermove", (e) => { if (e.pointerType !== "touch") { mouse.x = e.clientX; mouse.y = e.clientY; mouse.over = e.target; } }, { passive: true });
document.documentElement.addEventListener("pointerleave", () => { mouse.x = mouse.y = -1e4; });
// A finger has no "near", so a touch on or around the button counts.
addEventListener("pointerdown", (e) => {
  if (e.pointerType === "touch" && !e.target.closest?.(".chip") && doors.some((d) => gapTo(d.el.getBoundingClientRect(), e.clientX, e.clientY) < (d.toy ? 70 : 8))) gladTill = performance.now() + 3600;
}, { passive: true });
for (const d of doors) {
  d.el.addEventListener("focus", () => { if (d.el.matches(":focus-visible")) gladTill = Infinity; });
  d.el.addEventListener("blur", () => { gladTill = Math.min(gladTill, performance.now()); });
  d.el.addEventListener("click", () => { heartsOn(d.el, 14); gladTill = performance.now() + 3600; });
}
function cheer(on) {
  for (const [el, a] of world?.actors ?? []) {
    const r = el.getBoundingClientRect(), seen = r.bottom > 0 && r.top < innerHeight, scene = el.closest(".hero, .night");
    a.cheer(on && seen, scene ? Math.sign(innerWidth / 2 - r.left - r.width / 2) * r.width * (innerWidth > 820 ? 0.12 : 0.03) : 0);
  }
}
function greet(now, dt) {
  const k = Math.min(dt, 0.033), ease = (rate) => 1 - Math.exp(-rate * k); let close = false;
  for (const d of doors) {
    const r = d.el.getBoundingClientRect(); if (r.bottom < -80 || r.top > innerHeight + 80) { d.near = d.perk = 0; continue; }
    const gap = gapTo(r, mouse.x, mouse.y), reach = !d.toy ? 30 : mouse.over?.closest?.(".sign") ? 16 : mouse.over?.closest?.(".mark") ? 50 : 130;
    if (gap < reach) close = true;
    if (!d.toy || still) continue;
    const want = Math.max(clamp(1 - gap / (reach * 1.5), 0, 1), glad ? 0.85 : 0), was = d.near;
    d.near += (want - d.near) * ease(9); d.rise += ((want - d.perk) * 190 - d.rise * 11) * k; d.perk += d.rise * k;
    // The tag hangs and swings, the tail wags harder the closer you get, and the button leans toward you.
    d.sway += (-d.tag * 62 - d.sway * 2.2 + (glad ? Math.sin(now / 105) * 620 : Math.sin(now / 900) * 50)) * k + (d.near - was) * 260; d.tag = clamp(d.tag + d.sway * k, -48, 48);
    d.beat += (3.2 + d.near * 19) * k; const pull = gap < 300 ? d.near : 0;
    d.px += (clamp((mouse.x - r.left - r.width / 2) * 0.07, -12, 12) * pull - d.px) * ease(10); d.py += (clamp((mouse.y - r.top - r.height / 2) * 0.1, -6, 6) * pull - d.py) * ease(10);
    for (const [name, v] of [["near", d.near], ["perk", d.perk], ["tag", d.tag], ["wag", Math.sin(d.beat) * (5 + d.near * 17)], ["px", d.px], ["py", d.py]]) d.el.style.setProperty("--" + name, v.toFixed(3));
    d.el.classList.toggle("glad", glad);
  }
  // On a phone, stopping at the last button is as near as it gets: that wakes the two sleepers up, once per visit to it.
  if (thumbs.matches) {
    const r = last.el.getBoundingClientRect(), y = (r.top + r.bottom) / 2 / innerHeight;
    if (y < 0.15 || y > 0.8) settled = 0; else if (settled >= 0 && (settled += dt) > 1.6) { settled = -1; gladTill = Math.max(gladTill, now + 4200); }
  }
  const on = close || now < gladTill;
  if (on !== glad) {
    glad = on; cheered = now; cheer(on); heartAt = now + 250;
    tip.textContent = on ? tip.dataset.glad : tipSays; tip.classList.toggle("glad", on); tip.classList.remove("pop"); void tip.offsetWidth; tip.classList.add("pop");
  } else if (on && now - cheered > 400) { cheered = now; cheer(true); }
  if (on && now > heartAt) {
    heartAt = now + (still ? 1e9 : 420);
    for (const el of $$(".mark")) { const r = el.getBoundingClientRect(); if (r.top < innerHeight - 40 && r.bottom > 60 && r.width) { heartsOn(el, 2); if (!world && !still) hopPicture(el); } }
  }
}
// The sign hangs from ropes: it drifts a little in the air and swings when brushed.
function sway(now, dt) {
  const k = Math.min(dt, 0.033); swing.by += (-swing.at * 34 - swing.by * 1.5 + Math.sin(now / 1300) * 16) * k;
  swing.at = clamp(swing.at + swing.by * k, -7, 7); sign.style.setProperty("--swing", swing.at.toFixed(3) + "deg");
}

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
  if (!still && y < vh) sway(now, dt);
  greet(now, dt); lastY = y;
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
    world.grip(model); demo(); if (location.hostname === "localhost") window.__world = world;
    const soon = new IntersectionObserver(([e]) => { if (e.isIntersecting) { soon.disconnect(); world.warm(); } }, { rootMargin: "100% 0px" }); soon.observe($(".closet"));
  } catch (e) { console.warn("3D pets are not available here, showing pictures.", e); pictures(); }
})();
