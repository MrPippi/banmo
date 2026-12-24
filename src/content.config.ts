import { defineCollection } from 'astro:content';
import { glob } from 'astro/loaders';
import { templateSchema } from '../scripts/lib/schema.mjs';

const templates = defineCollection({
  loader: glob({
    base: './templates',
    pattern: '*/template.json',
    // 資料夾名稱就是網址代號
    generateId: ({ entry }) => entry.split('/')[0],
  }),
  schema: templateSchema,
});

export const collections = { templates };
