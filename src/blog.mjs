// Builds the blog: every src/posts/*.md becomes blog/<file name>.html, plus the blog's front page, its feed and sitemap.xml.
// Run with `npm run blog`, then commit blog/ and sitemap.xml too.
import { mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { Marked } from "marked";

const site = "https://dopawmine.com";
const store = "https://apps.apple.com/app/id6849759036";
const root = new URL("../", import.meta.url);
const file = path => new URL(path, root);

const esc = text => String(text).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
const slugify = text => text.toLowerCase().replace(/<[^>]+>|&[a-z#0-9]+;|['’]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
const day = date => new Date(`${date}T12:00:00Z`).toLocaleDateString("en-US", { year: "numeric", month: "long", day: "numeric", timeZone: "UTC" });

// ---- read the posts

const needed = ["title", "description", "date", "answer", "pet", "cover", "coverAlt"];

function read(name) {
  const raw = readFileSync(file(`src/posts/${name}`), "utf8");
  const [, head, body] = raw.match(/^---\n([\s\S]*?)\n---\n([\s\S]*)$/) ?? [];
  if (!head) throw new Error(`${name}: the file has to open with a header between two lines of ---`);
  const post = { slug: name.replace(/\.md$/, "") };
  for (const line of head.split("\n")) {
    const at = line.indexOf(":");
    post[line.slice(0, at).trim()] = line.slice(at + 1).trim();
  }
  const missing = needed.filter(key => !post[key]);
  if (missing.length) throw new Error(`${name}: missing ${missing.join(", ")}`);
  if (/\u2014/.test(raw)) throw new Error(`${name}: has an em dash, and the house rules say none`);
  if (post.description.length > 160) throw new Error(`${name}: the description is ${post.description.length} characters, keep it to 160`);

  const toc = [];
  const marked = new Marked({
    renderer: {
      heading({ tokens, depth }) {
        const text = this.parser.parseInline(tokens);
        const id = slugify(text);
        if (depth === 2) toc.push({ id, text });
        return `<h${depth} id="${id}">${text}</h${depth}>\n`;
      },
    },
  });
  post.html = marked.parse(body);
  post.toc = toc;
  post.minutes = Math.max(1, Math.round(body.split(/\s+/).length / 220));
  post.updated ||= post.date;
  post.url = `${site}/blog/${post.slug}`;
  return post;
}

const posts = readdirSync(file("src/posts/")).filter(name => name.endsWith(".md")).map(read)
  .sort((a, b) => b.date.localeCompare(a.date) || (a.order ?? 0) - (b.order ?? 0));

// ---- the pages

const page = ({ title, description, url, image, type, pet, heading, meta, body, data, current }) => `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>${esc(title)}</title>
  <meta name="description" content="${esc(description)}">
  <link rel="canonical" href="${url}">
  <meta property="og:type" content="${type}">
  <meta property="og:site_name" content="Dopawmine">
  <meta property="og:title" content="${esc(heading)}">
  <meta property="og:description" content="${esc(description)}">
  <meta property="og:url" content="${url}">
  <meta property="og:image" content="${image}">
  <meta name="twitter:card" content="summary_large_image">
  <meta name="apple-itunes-app" content="app-id=6849759036">
  <link rel="alternate" type="application/rss+xml" title="Dopawmine blog" href="/blog/feed.xml">
  <link rel="icon" href="/images/icon-64.png">
  <link rel="apple-touch-icon" href="/images/icon-180.png">
  <meta name="theme-color" content="#8fce62" media="(prefers-color-scheme: light)">
  <meta name="theme-color" content="#4b3f96" media="(prefers-color-scheme: dark)">
  <link rel="preload" href="/fonts/fredoka-bold.woff2" as="font" type="font/woff2" crossorigin>
  <link rel="stylesheet" href="/css/legal.css">
  <link rel="stylesheet" href="/css/blog.css">
  <script type="application/ld+json">${JSON.stringify(data).replace(/</g, "\\u003c")}</script>
</head>
<body class="blog">
  <header class="bar">
    <a class="brand" href="/" aria-label="Dopawmine home page"><img src="/images/icon-64.png" width="40" height="40" alt=""><span>Dopawmine</span></a>
    <a class="tab" href="/blog/"${current ? ' aria-current="page"' : ""}>Blog</a>
    <a class="tab" href="${store}">Get the app</a>
  </header>
  <main>
    <div class="top">
      <div class="top-in">
        <h1>${esc(heading)}</h1>
        <p class="meta">${meta}</p>
      </div>
      <svg class="hill" viewBox="0 0 1440 120" preserveAspectRatio="none" aria-hidden="true"><path d="M0 120V70C300 10 560 2 820 40s420 46 620-14v94z"/></svg>
      <img class="pet" src="/images/pets/${pet}.webp" width="800" height="600" alt="">
    </div>
${body}
  </main>
  <footer><div class="foot"><p>© 2027 Rethvick. This site uses no cookies, analytics or trackers.</p><a href="/">Home</a><a href="/blog/">Blog</a><a href="/#support">Support</a><a href="/privacy">Privacy</a><a href="/terms">Terms of Use</a></div></footer>
</body>
</html>
`;

const card = (post, level) => `<li><a href="/blog/${post.slug}"><img src="/images/places/${post.cover}.webp" width="640" height="735" alt="${esc(post.coverAlt)}" loading="lazy"><div><h${level}>${esc(post.title)}</h${level}><p>${esc(post.description)}</p><span>${day(post.date)} · ${post.minutes} min read</span></div></a></li>`;

const maker = { "@type": "Organization", name: "Dopawmine", url: `${site}/`, logo: `${site}/images/icon-256.png` };

function article(post) {
  const more = posts.filter(other => other !== post).slice(0, 3);
  return page({
    title: `${post.title} | Dopawmine`, heading: post.title, description: post.description, url: post.url, type: "article", pet: post.pet,
    image: `${site}/images/share.jpg`,
    meta: `By the makers of Dopawmine<br><time datetime="${post.date}">${day(post.date)}</time>${post.updated > post.date ? `, updated <time datetime="${post.updated}">${day(post.updated)}</time>` : ""} · ${post.minutes} min read`,
    data: {
      "@context": "https://schema.org", "@type": "BlogPosting", headline: post.title, description: post.description, mainEntityOfPage: post.url,
      image: `${site}/images/share.jpg`, datePublished: post.date, dateModified: post.updated, author: maker, publisher: maker,
    },
    body: `    <article class="page">
    <section class="summary">
      <h2>The short answer</h2>
      <p>${esc(post.answer)}</p>
    </section>
    <nav class="toc" aria-label="Contents">
      <strong>In this post</strong>
      <ol>
${post.toc.map(({ id, text }) => `        <li><a href="#${id}">${text}</a></li>`).join("\n")}
      </ol>
    </nav>
${post.html}
    <aside class="card try">
      <h3>A walking buddy that fits in your pocket</h3>
      <p>Dopawmine is a cozy iPhone game where a 3D puppy or kitten walks, eats and plays when you do. Walks start at 50 steps. Free to download, with optional purchases, for iOS 18 or later.</p>
      <p><a class="get" href="${store}">Get it on the App Store</a></p>
    </aside>
    <p class="fine">This post is general information and not medical advice. If you have a health condition or have not moved much in a long time, ask your doctor what is right for you.</p>
${more.length ? `    <section class="more">
      <h2>Keep reading</h2>
      <ul class="posts">
        ${more.map(other => card(other, 3)).join("\n        ")}
      </ul>
    </section>
` : ""}    </article>`,
  });
}

const about = "Small walks, step counting and cozy games, from the makers of Dopawmine. Plain answers, with the sources linked.";

const front = page({
  title: "Blog | Dopawmine", heading: "Small steps, written down", description: about, url: `${site}/blog/`, type: "website", pet: "lumi-walk", current: true,
  image: `${site}/images/share.jpg`, meta: esc(about),
  data: { "@context": "https://schema.org", "@type": "Blog", name: "Dopawmine blog", url: `${site}/blog/`, description: about, publisher: maker },
  body: `    <ul class="posts front">
      ${posts.map(post => card(post, 2)).join("\n      ")}
    </ul>`,
});

const feed = `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom"><channel>
<title>Dopawmine blog</title><link>${site}/blog/</link><description>${esc(about)}</description><language>en</language>
<atom:link href="${site}/blog/feed.xml" rel="self" type="application/rss+xml"/>
${posts.map(post => `<item><title>${esc(post.title)}</title><link>${post.url}</link><guid>${post.url}</guid><pubDate>${new Date(`${post.date}T12:00:00Z`).toUTCString()}</pubDate><description>${esc(post.description)}</description></item>`).join("\n")}
</channel></rss>
`;

const newest = posts.map(post => post.updated).sort().at(-1);
const places = [{ url: `${site}/` }, { url: `${site}/blog/`, date: newest }, ...posts.map(post => ({ url: post.url, date: post.updated })), { url: `${site}/privacy` }, { url: `${site}/terms` }];
const map = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${places.map(({ url, date }) => `  <url><loc>${url}</loc>${date ? `<lastmod>${date}</lastmod>` : ""}</url>`).join("\n")}
</urlset>
`;

// blog/ holds nothing but built files, so start clean and a deleted post goes away.
rmSync(file("blog/"), { recursive: true, force: true });
mkdirSync(file("blog/"));
for (const post of posts) writeFileSync(file(`blog/${post.slug}.html`), article(post));
writeFileSync(file("blog/index.html"), front);
writeFileSync(file("blog/feed.xml"), feed);
writeFileSync(file("sitemap.xml"), map);
console.log(`${posts.length} posts built: ${posts.map(post => post.slug).join(", ")}`);
