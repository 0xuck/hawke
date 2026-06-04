import { z } from 'zod';

export const TechnicalMetricsSchema = z.object({
  heading_hierarchy: z.object({
    has_h1: z.boolean(),
    h1_count: z.number(),
    outline: z.array(z.object({ level: z.number(), text: z.string() })),
    is_logical: z.boolean(),
  }),
  color_contrast: z.object({
    samples: z.array(z.object({
      fg: z.string(),
      bg: z.string(),
      ratio: z.number(),
      passes_aa: z.boolean(),
    })),
    avg_ratio: z.number(),
    fail_count: z.number(),
  }),
  fonts: z.object({
    families: z.array(z.string()),
    sizes: z.array(z.number()),
  }),
  palette: z.object({
    colors: z.array(z.string()),
    count: z.number(),
  }),
  buttons: z.object({
    variants: z.number(),
    styles: z.array(z.string()),
  }),
});

export type TechnicalMetrics = z.infer<typeof TechnicalMetricsSchema>;
