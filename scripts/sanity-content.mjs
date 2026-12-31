import { readFile } from 'node:fs/promises';
import { toHTML } from '@portabletext/to-html';

export const categories = [
  'Aprender el método',
  'Para dar la clase',
  'Decidir con evidencia',
  'Lo que no se puede afirmar',
];

export const slugPattern = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
export const escapeHTML = (value) => String(value).replace(/[&<>"']/g, (character) => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
})[character]);

const query = `*[_type == "blogPost"] | order(publishedAt desc, _id asc) {
  title, "slug": slug.current, excerpt, category, readingMinutes, publishedAt,
  seoTitle, seoDescription, "updatedAt": _updatedAt,
  "cover": cover {alt, "url": asset->url},
  body[] { ..., _type == "image" => {"url": asset->url} }
}`;

function safeImage(image) {
  if (!image?.url) return '';
  const url = new URL(image.url);
  if (url.origin !== 'https://cdn.sanity.io' || !url.pathname.startsWith('/images/')) {
    throw new Error('La imagen del artículo debe estar alojada en Sanity.');
  }
  return `<img src="${escapeHTML(url.href)}" alt="${escapeHTML(image.alt || '')}" loading="lazy" decoding="async" style="display:block;width:100%;height:auto">`;
}

export function portableBody(body) {
  return toHTML(body, {
    components: {
      types: { image: ({ value }) => `<figure class="artf">${safeImage(value)}</figure>` },
    },
    onMissingComponent: (message) => { throw new Error(message); },
  });
}

export function coverImage(cover) {
  return safeImage(cover);
}

export async function getPosts() {
  const { SANITY_API_PROJECT_ID: projectId, SANITY_API_DATASET: dataset,
    SANITY_API_READ_TOKEN: token } = process.env;
  const fixture = process.argv[2];
  let posts = [];
  if (fixture) {
    if (process.env.VERCEL) throw new Error('Los artículos de prueba solo se admiten en la compilación local.');
    const input = (await readFile(fixture, 'utf8')).trim();
    posts = input.startsWith('[') ? JSON.parse(input) : input.split('\n').map((line) => {
      const doc = JSON.parse(line);
      return { ...doc, slug: doc.slug.current };
    });
  } else if (projectId || dataset || token || process.env.VERCEL) {
    if (!/^[a-z0-9]+$/.test(projectId || '') || !/^[a-z0-9_-]+$/.test(dataset || '')) {
      throw new Error('Configura SANITY_API_PROJECT_ID y SANITY_API_DATASET en Vercel.');
    }
    const url = new URL(`https://${projectId}.api.sanity.io/v2025-02-19/data/query/${dataset}`);
    url.search = new URLSearchParams({ query, perspective: 'published' });
    const response = await fetch(url, {
      headers: token ? { Authorization: `Bearer ${token}` } : {},
      signal: AbortSignal.timeout(15000),
    });
    if (!response.ok) throw new Error(`La consulta de Sanity devolvió HTTP ${response.status}.`);
    ({ result: posts } = await response.json());
  }

  const slugs = new Set();
  for (const post of posts) {
    if (!slugPattern.test(post.slug || '') || slugs.has(post.slug) ||
        !post.title?.trim() || !post.excerpt?.trim() || !categories.includes(post.category) ||
        !Number.isInteger(post.readingMinutes) || post.readingMinutes < 1 ||
        !Number.isFinite(Date.parse(post.publishedAt)) || !Array.isArray(post.body) || !post.body.length) {
      throw new Error(`Revisa los campos obligatorios y la unicidad del slug del artículo: ${post.slug || '(vacío)'}.`);
    }
    slugs.add(post.slug);
  }
  return posts;
}
