import {
  pgTable,
  uuid,
  varchar,
  boolean,
  timestamp,
} from "drizzle-orm/pg-core";

export const upstreamLLM = pgTable("upstream_llm", {
  id: uuid("id")
    .primaryKey()
    .$defaultFn(() => crypto.randomUUID()),
  name: varchar("name").notNull(),
  protocol: varchar("protocol", { length: 20 }).notNull(),
  baseUrl: varchar("base_url").notNull(),
  apiKey: varchar("api_key").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).$defaultFn(
    () => new Date()
  ),
  updatedAt: timestamp("updated_at", { withTimezone: true }).$defaultFn(
    () => new Date()
  ),
});

export const gatewayInstance = pgTable("gateway_instance", {
  id: uuid("id")
    .primaryKey()
    .$defaultFn(() => crypto.randomUUID()),
  name: varchar("name").notNull(),
  upstreamId: uuid("upstream_id")
    .references(() => upstreamLLM.id, { onDelete: "cascade" })
    .notNull(),
  authMode: varchar("auth_mode", { length: 20 }).notNull(),
  enabled: boolean("enabled").notNull().$defaultFn(() => true),
  pathPrefix: varchar("path_prefix")
    .unique()
    .$defaultFn(() => crypto.randomUUID()),
  createdAt: timestamp("created_at", { withTimezone: true }).$defaultFn(
    () => new Date()
  ),
  updatedAt: timestamp("updated_at", { withTimezone: true }).$defaultFn(
    () => new Date()
  ),
});

export type UpstreamLLM = typeof upstreamLLM.$inferSelect;
export type UpstreamLLMInsert = typeof upstreamLLM.$inferInsert;
export type GatewayInstance = typeof gatewayInstance.$inferSelect;
export type GatewayInstanceInsert = typeof gatewayInstance.$inferInsert;
