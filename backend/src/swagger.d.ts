import type { FastifySchema } from "fastify";

declare module "fastify" {
  interface FastifySchema {
    tags?: string[];
    summary?: string;
    description?: string;
    operationId?: string;
    consumes?: string[];
    produces?: string[];
    security?: Array<Record<string, string[]>>;
    deprecated?: boolean;
    hide?: boolean;
  }
}
