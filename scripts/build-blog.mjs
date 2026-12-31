import { cp, mkdir, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parse } from 'parse5';
import { createIndex } from 'pagefind';
import { coverImage, escapeHTML, getPosts, portableBody } from './sanity-content.mjs';

const root = fileURLToPath(new URL('../', import.meta.url));
const output = join(root, 'build');
const site = 'https://www.aesteros.com';
const excluded = new Set(['build', 'scripts', 'studio', 'node_modules', 'pagefind',
  'package.json', 'package-lock.json', 'vercel.json']);

const get = (node, name) => node?.attrs?.find((attr) => attr.name === name)?.value;
const hasClass = (node, name) => get(node, 'class')?.split(/\s+/).includes(name);
function find(node, predicate) {
  if (predicate(node)) return node;
  for (const child of node.childNodes ?? []) {
    const match = find(child, predicate);
    if (match) return match;
  }
}
const byId = (node, id) => find(node, (element) => get(element, 'id') === id);
const bounds = (node) => node.sourceCodeLocation;
const markup = (source, node) => node ? source.slice(bounds(node).startOffset, bounds(node).endOffset) : '';
function replaceRanges(source, changes) {
  for (const [start, end, text] of changes.sort((a, b) => b[0] - a[0])) {
    source = source.slice(0, start) + text + source.slice(end);
  }
  return source;
}
const parsed = (source) => parse(source, { sourceCodeLocationInfo: true });
const pagePath = (path) => join(output, path.slice(1), 'index.html');
const routeJson = /^window\.__AE_META__=(.*?);window\.__AE_P2V__=(.*?);\n/;
const sourceJS = await readFile(join(root, 'js/aesteros.js'), 'utf8');
const match = sourceJS.match(routeJson);
if (!match) throw new Error('No se encontró la tabla de rutas del sitio.');
const routes = JSON.parse(match[1]);
const viewForPath = JSON.parse(match[2]);
const posts = await getPosts();

const blogPage = await readFile(join(root, 'blog/index.html'), 'utf8');
const blogTree = parsed(blogPage);
const blogSection = byId(blogTree, 'v-blog');
const cards = find(blogSection, (node) => hasClass(node, 'posts'));
const legacyCard = (view) => find(cards, (node) => get(node, 'href') === `#${view}`);
const genericCover = legacyCard('a-mapa');
const pilotArticle = byId(blogTree, 'v-a-mapa');
const postViews = new Map();

for (const post of posts) {
  const path = `/blog/${post.slug}`;
  const existing = viewForPath[path];
  const view = existing ?? `cms-blog-${post.slug}`;
  if (!existing && (routes[view] || byId(blogTree, `v-${view}`))) throw new Error(`Ruta duplicada: ${path}`);
  const oldArticle = existing ? byId(blogTree, `v-${view}`) : null;
  const card = existing ? legacyCard(view) : genericCover;
  const image = coverImage(post.cover);
  const fallbackFigure = markup(blogPage, find(oldArticle ?? pilotArticle, (node) => hasClass(node, 'artf')))
    .replaceAll('id="tg', `id="cms-${view}-tg`).replaceAll('url(#tg', `url(#cms-${view}-tg`);
  const fallbackThumbnail = markup(blogPage, find(card, (node) => hasClass(node, 'pm')))
    .replaceAll('id="tg', `id="cms-card-${view}-tg`).replaceAll('url(#tg', `url(#cms-card-${view}-tg`);
  const cta = markup(blogPage, find(oldArticle ?? pilotArticle, (node) => hasClass(node, 'artc')));
  postViews.set(view, {
    existing, post,
    card: `<a class="post" href="${path}" data-l="${escapeHTML(post.category)}" data-rv>${image ?
      `<span class="pm">${image}</span>` : fallbackThumbnail}<em>${escapeHTML(post.category)}</em><b>${escapeHTML(post.title)}</b><span class="rd">${post.readingMinutes} min de lectura</span></a>`,
    article: `<article class="art"><a class="lnk" href="/blog">Volver al blog</a><span class="eyebrow">${escapeHTML(post.category)} · Artículo</span><h1>${escapeHTML(post.title)}</h1><p class="sub">${escapeHTML(post.excerpt)}</p>${image ?
      `<figure class="artf">${image}</figure>` : fallbackFigure}${portableBody(post.body)}${cta}</article>`,
  });
  routes[view] = { p: path, u: site + path, t: post.seoTitle || post.title, d: post.seoDescription || post.excerpt };
  viewForPath[path] = view;
}

const updatedJS = sourceJS.replace(routeJson, () =>
  `window.__AE_META__=${JSON.stringify(routes)};window.__AE_P2V__=${JSON.stringify(viewForPath)};\n`);
const scriptVersion = createHash('sha256').update(updatedJS).digest('hex').slice(0, 8);

function articleHead(source, tree, meta, post) {
  const head = find(tree, (node) => node.tagName === 'head');
  const seo = {
    description: meta.d, 'og:description': meta.d, 'twitter:description': meta.d,
    'og:title': meta.t, 'twitter:title': meta.t, 'og:url': meta.u,
  };
  return head.childNodes.flatMap((node) => {
    const range = bounds(node);
    const key = get(node, 'name') ?? get(node, 'property');
    let replacement;
    if (node.tagName === 'title') replacement = `<title>${escapeHTML(meta.t)}</title>`;
    if (node.tagName === 'meta' && Object.hasOwn(seo, key)) {
      replacement = `<meta ${get(node, 'name') ? 'name' : 'property'}="${key}" content="${escapeHTML(seo[key])}">`;
    }
    if (get(node, 'rel') === 'canonical') replacement = `<link rel="canonical" href="${meta.u}">`;
    if (get(node, 'type') === 'application/ld+json') {
      const data = JSON.parse(node.childNodes[0].value);
      const article = data['@graph'].find((entry) => entry['@type'] === 'Article');
      Object.assign(article, { '@id': meta.u + '#webpage', url: meta.u, name: meta.t,
        headline: meta.t, description: meta.d, datePublished: post.publishedAt,
        dateModified: post.updatedAt || post.publishedAt });
      replacement = `<script type="application/ld+json">${JSON.stringify(data).replaceAll('<', '\\u003c')}</script>`;
    }
    return replacement ? [[range.startOffset, range.endOffset, replacement]] : [];
  });
}

function renderPage(source, active, newPage = false) {
  const tree = parsed(source);
  const changes = [];
  const blog = byId(tree, 'v-blog');
  const list = find(blog, (node) => hasClass(node, 'posts'));
  const { startTag, endTag } = bounds(list);
  const newCards = [...postViews.values()].filter(({ existing }) => !existing).map(({ card }) => card);
  const currentCards = list.childNodes.map((node) => {
    const view = get(node, 'href')?.slice(1);
    return postViews.get(view)?.card ?? markup(source, node);
  });
  changes.push([startTag.endOffset, endTag.startOffset, [...newCards, ...currentCards].join('')]);

  const newArticles = [];
  for (const [view, { existing, article }] of postViews) {
    if (existing) {
      const section = byId(tree, `v-${view}`);
      const range = bounds(find(section, (node) => node.tagName === 'article'));
      changes.push([range.startOffset, range.endOffset, article]);
    } else {
      newArticles.push(`<section class="view lt" id="v-${view}" data-nav="blog"${active === view ? '' : ' hidden'}>${article}</section>`);
    }
  }
  changes.push([bounds(blog).endOffset, bounds(blog).endOffset, newArticles.join('')]);
  if (newPage) {
    const html = find(tree, (node) => node.tagName === 'html');
    const attribute = bounds(html).attrs['data-view'];
    changes.push([attribute.startOffset, attribute.endOffset, `data-view="${active}"`]);
    const oldVisible = byId(tree, 'v-a-mapa');
    const oldEnd = bounds(oldVisible).startTag.endOffset - 1;
    changes.push([oldEnd, oldEnd, ' hidden']);
  }
  const current = postViews.get(active);
  if (current) changes.push(...articleHead(source, tree, routes[active], current.post));
  return replaceRanges(source, changes).replace(/(src="js\/aesteros\.js\?v=)[^"]+/, (_, prefix) => prefix + scriptVersion);
}

await rm(output, { recursive: true, force: true });
await mkdir(output);
for (const entry of await readdir(root)) {
  if (!entry.startsWith('.') && !excluded.has(entry)) {
    await cp(join(root, entry), join(output, entry), { recursive: true });
  }
}

if (posts.length) {
  const template = await readFile(join(root, 'blog/como-leer-un-mapa-de-atencion/index.html'), 'utf8');
  for (const [view, { p }] of Object.entries(routes)) {
    const newPage = postViews.has(view) && !postViews.get(view).existing;
    const destination = pagePath(p);
    const source = newPage ? template : await readFile(destination, 'utf8');
    await mkdir(dirname(destination), { recursive: true });
    await writeFile(destination, renderPage(source, view, newPage));
  }
  const errorPage = join(output, '404.html');
  await writeFile(errorPage, renderPage(await readFile(errorPage, 'utf8'), 'error'));
  await writeFile(join(output, 'js/aesteros.js'), updatedJS);
  const sitemapPath = join(output, 'sitemap.xml');
  let sitemap = await readFile(sitemapPath, 'utf8');
  for (const [view, { existing, post }] of postViews) {
    const date = new Date(post.updatedAt || post.publishedAt).toISOString().slice(0, 10);
    const entry = `    <loc>${routes[view].u}</loc>\n    <lastmod>${date}</lastmod>`;
    if (existing) {
      const start = sitemap.indexOf(`    <loc>${routes[view].u}</loc>`);
      if (start === -1) throw new Error(`Falta ${routes[view].p} en el sitemap.`);
      const end = sitemap.indexOf('</lastmod>', start) + '</lastmod>'.length;
      sitemap = sitemap.slice(0, start) + entry + sitemap.slice(end);
    } else {
      sitemap = sitemap.replace('</urlset>', `  <url>\n${entry}\n  </url>\n</urlset>`);
    }
  }
  await writeFile(sitemapPath, sitemap);
}

const { index, errors } = await createIndex({ rootSelector: 'main' });
if (!index) throw new Error(JSON.stringify(errors));
try {
  for (const [view, { p, t }] of Object.entries(routes)) {
    if (view === 'entrar') continue;
    const source = await readFile(pagePath(p), 'utf8');
    const section = byId(parsed(source), `v-${view}`);
    if (!section) throw new Error(`No se encontró el contenido de ${p} para Pagefind.`);
    const { errors: indexErrors } = await index.addHTMLFile({
      url: p,
      content: `<!doctype html><html lang="es"><head><title>${escapeHTML(t)}</title></head><body><main>${markup(source, section)}</main></body></html>`,
    });
    if (indexErrors.length) throw new Error(JSON.stringify(indexErrors));
  }
  const { errors: writeErrors } = await index.writeFiles({ outputPath: join(output, 'pagefind') });
  if (writeErrors.length) throw new Error(JSON.stringify(writeErrors));
} finally {
  await index.deleteIndex();
}
console.log(`Blog: ${posts.length} artículos de Sanity. Pagefind y sitio listos.`);
