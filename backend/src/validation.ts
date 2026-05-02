import { z } from "zod";

export const upstreamCreateSchema = z.object({
  name: z.string().min(1),
  protocol: z.enum(["openai", "anthropic"]),
  base_url: z.string().min(1),
  api_key: z.string().min(1),
});

export const upstreamUpdateSchema = z.object({
  name: z.string().optional(),
  protocol: z.enum(["openai", "anthropic"]).optional(),
  base_url: z.string().optional(),
  api_key: z.string().optional(),
});

export const instanceCreateSchema = z.object({
  name: z.string().min(1),
  upstream_id: z.string().uuid(),
  auth_mode: z.enum(["fixed", "passthrough"]),
});

export const instanceUpdateSchema = z.object({
  name: z.string().optional(),
  upstream_id: z.string().uuid().optional(),
  auth_mode: z.enum(["fixed", "passthrough"]).optional(),
  enabled: z.boolean().optional(),
});

export const logQuerySchema = z.object({
  start_time: z.string().optional(),
  end_time: z.string().optional(),
  status_code: z.coerce.number().int().optional(),
  instance_id: z.string().optional(),
  path_search: z.string().optional(),
  page: z.coerce.number().int().min(1).default(1),
  page_size: z.coerce.number().int().min(1).max(100).default(20),
});

export type UpstreamCreate = z.infer<typeof upstreamCreateSchema>;
export type UpstreamUpdate = z.infer<typeof upstreamUpdateSchema>;
export type InstanceCreate = z.infer<typeof instanceCreateSchema>;
export type InstanceUpdate = z.infer<typeof instanceUpdateSchema>;
export type LogQuery = z.infer<typeof logQuerySchema>;
