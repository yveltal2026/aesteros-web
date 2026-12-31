import { defineConfig, defineField, defineType } from 'sanity';
import { structureTool } from 'sanity/structure';

const categories = [
  'Aprender el método',
  'Para dar la clase',
  'Decidir con evidencia',
  'Lo que no se puede afirmar',
];

const image = defineField({
  name: 'image',
  title: 'Imagen',
  type: 'image',
  fields: [
    defineField({ name: 'alt', title: 'Texto alternativo', type: 'string',
      validation: (Rule) => Rule.required() }),
  ],
});

const blogPost = defineType({
  name: 'blogPost',
  title: 'Artículo del blog',
  type: 'document',
  initialValue: () => ({ publishedAt: new Date().toISOString() }),
  fields: [
    defineField({ name: 'title', title: 'Título', type: 'string', validation: (Rule) => Rule.required() }),
    defineField({
      name: 'slug', title: 'URL del artículo', type: 'slug',
      description: 'Conserva la URL una vez publicado el artículo.',
      options: { source: 'title', maxLength: 100 },
      validation: (Rule) => Rule.required().custom((value) =>
        /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(value?.current || '') || 'Usa minúsculas, números y guiones.'),
    }),
    defineField({
      name: 'category', title: 'Línea editorial', type: 'string',
      options: { list: categories }, validation: (Rule) => Rule.required(),
    }),
    defineField({ name: 'excerpt', title: 'Entradilla', type: 'text', rows: 3,
      validation: (Rule) => Rule.required() }),
    defineField({ name: 'readingMinutes', title: 'Minutos de lectura', type: 'number',
      validation: (Rule) => Rule.required().integer().min(1) }),
    defineField({ name: 'publishedAt', title: 'Fecha de publicación', type: 'datetime',
      validation: (Rule) => Rule.required() }),
    defineField({ ...image, name: 'cover', title: 'Imagen de portada' }),
    defineField({
      name: 'body', title: 'Contenido', type: 'array', of: [
        { type: 'block', styles: [
          { title: 'Párrafo', value: 'normal' },
          { title: 'Título de sección', value: 'h2' },
          { title: 'Subtítulo', value: 'h3' },
          { title: 'Cita', value: 'blockquote' },
        ] },
        image,
      ],
      validation: (Rule) => Rule.required().min(1),
    }),
    defineField({ name: 'seoTitle', title: 'Título SEO', type: 'string' }),
    defineField({ name: 'seoDescription', title: 'Descripción SEO', type: 'text', rows: 2 }),
  ],
});

export default defineConfig({
  name: 'aesteros-blog',
  title: 'Aesteros · Blog',
  projectId: import.meta.env.SANITY_STUDIO_PROJECT_ID || '7i1r7z1o',
  dataset: import.meta.env.SANITY_STUDIO_DATASET || 'production',
  basePath: '/studio',
  plugins: [structureTool()],
  schema: { types: [blogPost] },
});
