import type { ConfigRule } from "../types.js";

interface MatchInput {
  pathname: string;
  userMessage: string;
}

/**
 * Extract the last user message content from a request body.
 * Works for both OpenAI and Anthropic message formats.
 */
export function extractUserMessage(body: any): string {
  const messages: any[] = body?.messages;
  if (!Array.isArray(messages) || messages.length === 0) return "";
  const lastUser = [...messages]
    .reverse()
    .find((m: any) => m?.role === "user");
  if (!lastUser) return "";
  const content = lastUser.content;
  if (typeof content === "string") return content;
  if (Array.isArray(content)) {
    // Anthropic format: content is array of blocks
    return content
      .filter((b: any) => b?.type === "text")
      .map((b: any) => b.text)
      .join("");
  }
  return "";
}

/**
 * Check if a single rule matches the given input.
 * If rule has a path, it must match the request pathname first.
 * Then the pattern must match the user message.
 */
export function matchRule(rule: ConfigRule, input: MatchInput): boolean {
  // Path check: if rule has a path, it must match exactly
  if (rule.path !== undefined && rule.path !== input.pathname) {
    return false;
  }

  // Content check
  if (rule.matchType === "contains") {
    return input.userMessage.includes(rule.pattern);
  }
  // regex
  try {
    return new RegExp(rule.pattern).test(input.userMessage);
  } catch {
    // Invalid regex — don't match
    return false;
  }
}

/**
 * Find the first matching rule by iterating the rule list in order.
 * Returns null if no rule matches.
 */
export function findFirstMatch(
  rules: ConfigRule[],
  input: MatchInput,
): ConfigRule | null {
  return rules.find((rule) => matchRule(rule, input)) ?? null;
}
