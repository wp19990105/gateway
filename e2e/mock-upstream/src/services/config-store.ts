import { writeFileSync } from "node:fs";
import type { AppConfig, ConfigRule } from "../types.js";

const DEFAULT_CONFIG: AppConfig = {
  defaultResponse: "No matching rule. I'm a mock LLM.",
  rules: [],
};

let config: AppConfig = { ...DEFAULT_CONFIG, rules: [] };

export function getConfig(): AppConfig {
  return config;
}

export function setConfig(newConfig: AppConfig): void {
  config = newConfig;
}

export function persistConfig(configPath: string): void {
  try {
    writeFileSync(configPath, JSON.stringify(config, null, 2), "utf-8");
  } catch (err) {
    console.error("Failed to persist config:", err);
  }
}

export function addRule(
  rule: ConfigRule,
  configPath: string,
): ConfigRule {
  config.rules.push(rule);
  persistConfig(configPath);
  return rule;
}

export function updateRule(
  id: string,
  updates: Partial<ConfigRule>,
  configPath: string,
): ConfigRule | null {
  const index = config.rules.findIndex((r) => r.id === id);
  if (index === -1) return null;
  config.rules[index] = { ...config.rules[index], ...updates };
  persistConfig(configPath);
  return config.rules[index];
}

export function deleteRule(id: string, configPath: string): boolean {
  const index = config.rules.findIndex((r) => r.id === id);
  if (index === -1) return false;
  config.rules.splice(index, 1);
  persistConfig(configPath);
  return true;
}

export function deleteAllRules(configPath: string): void {
  config.rules = [];
  persistConfig(configPath);
}

export function reorderRules(ids: string[], configPath: string): ConfigRule[] {
  const map = new Map(config.rules.map((r) => [r.id, r]));
  config.rules = ids.map((id) => map.get(id)!).filter(Boolean);
  persistConfig(configPath);
  return config.rules;
}

export function updateDefaultResponse(
  text: string,
  configPath: string,
): string {
  config.defaultResponse = text;
  persistConfig(configPath);
  return text;
}

export function getDefaultConfig(): AppConfig {
  return { ...DEFAULT_CONFIG, rules: [] };
}
