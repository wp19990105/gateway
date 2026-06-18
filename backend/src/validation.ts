import { z } from "zod";
import { zodToJsonSchema } from "zod-to-json-schema";

// ========== Zod schemas (source of truth) ==========

export const upstreamCreateSchema = z.object({
  name: z.string().min(1).max(200).describe("上游显示名称"),
  protocol: z.enum(["openai", "anthropic"]).describe("上游协议类型"),
  base_url: z.string().min(1).max(2000).describe("上游 API 地址"),
  api_key: z.string().min(1).max(500).describe("认证密钥"),
});

export const upstreamUpdateSchema = z.object({
  name: z.string().max(200).optional().describe("上游显示名称"),
  protocol: z.enum(["openai", "anthropic"]).optional().describe("上游协议类型"),
  base_url: z.string().max(2000).optional().describe("上游 API 地址"),
  api_key: z.string().max(500).optional().describe("认证密钥"),
});

export const analysisConfigSchema = z.object({
  enabled: z.boolean().describe("是否启用会话分析"),
  sessionHeaderName: z.string().max(200).optional().describe("会话 ID 请求头名称"),
}).superRefine((data, ctx) => {
  if (data.enabled && (!data.sessionHeaderName || data.sessionHeaderName.trim() === "")) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      message: "启用会话分析时，会话 ID 请求头名称为必填",
      path: ["sessionHeaderName"],
    });
  }
});

export const instanceCreateSchema = z.object({
  name: z.string().min(1).max(200).describe("实例显示名称"),
  upstream_id: z.string().uuid().describe("关联上游 ID"),
  auth_mode: z.enum(["fixed", "passthrough"]).describe("认证模式"),
  analysis_config: analysisConfigSchema.optional().describe("会话分析配置"),
});

export const instanceUpdateSchema = z.object({
  name: z.string().max(200).optional().describe("实例显示名称"),
  upstream_id: z.string().uuid().optional().describe("关联上游 ID"),
  auth_mode: z.enum(["fixed", "passthrough"]).optional().describe("认证模式"),
  analysis_config: analysisConfigSchema.optional().nullable().describe("会话分析配置"),
});

export const logQuerySchema = z.object({
  start_time: z.string().optional().describe("开始时间 (ISO 8601)"),
  end_time: z.string().optional().describe("结束时间 (ISO 8601)"),
  status_code: z.coerce.number().int().optional().describe("HTTP 状态码过滤"),
  instance_id: z.string().optional().describe("网关实例 ID 过滤"),
  path_search: z.string().optional().describe("请求路径模糊搜索"),
  page: z.coerce.number().int().min(1).default(1).describe("页码"),
  page_size: z.coerce.number().int().min(1).max(100).default(20).describe("每页条数"),
});

export const sessionQuerySchema = z.object({
  instance_id: z.string(),
  page: z.coerce.number().int().min(1).default(1).describe("页码"),
  page_size: z.coerce.number().int().min(1).max(100).default(20).describe("每页条数"),
});

export const sessionRequestQuerySchema = z.object({
  session_id: z.string().min(1).describe("会话 ID"),
  instance_id: z.string().describe("网关实例 ID"),
  page: z.coerce.number().int().min(1).default(1).describe("页码"),
  page_size: z.coerce.number().int().min(1).max(100).default(20).describe("每页条数"),
});

// ========== Types ==========

export type UpstreamCreate = z.infer<typeof upstreamCreateSchema>;
export type UpstreamUpdate = z.infer<typeof upstreamUpdateSchema>;
export type InstanceCreate = z.infer<typeof instanceCreateSchema>;
export type InstanceUpdate = z.infer<typeof instanceUpdateSchema>;
export type LogQuery = z.infer<typeof logQuerySchema>;
export type SessionQuery = z.infer<typeof sessionQuerySchema>;
export type SessionRequestQuery = z.infer<typeof sessionRequestQuerySchema>;

// ========== JSON Schema exports (for Fastify route schema + Swagger) ==========

export function toJsonSchema(schema: z.ZodType) {
  return zodToJsonSchema(schema, { target: "openApi3" }) as Record<string, unknown>;
}

export const upstreamCreateJsonSchema = toJsonSchema(upstreamCreateSchema);
export const upstreamUpdateJsonSchema = toJsonSchema(upstreamUpdateSchema);
export const instanceCreateJsonSchema = toJsonSchema(instanceCreateSchema);
export const instanceUpdateJsonSchema = toJsonSchema(instanceUpdateSchema);
export const logQueryJsonSchema = toJsonSchema(logQuerySchema);
export const sessionRequestQueryJsonSchema = toJsonSchema(sessionRequestQuerySchema);
