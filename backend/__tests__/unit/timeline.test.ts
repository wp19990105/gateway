import { describe, it, expect } from "vitest";
import { computeTimeline, generateSequenceDSL } from "../../src/timeline";

function openaiRequest(messages: Array<Record<string, unknown>>) {
  return JSON.stringify({ model: "gpt-4", messages });
}

function openaiResponse(content: string) {
  return JSON.stringify({
    choices: [{ index: 0, message: { role: "assistant", content } }],
  });
}

function openaiToolCallResponse(name: string, args: string) {
  return JSON.stringify({
    choices: [{
      index: 0,
      message: {
        role: "assistant",
        content: null,
        tool_calls: [{ id: "call_1", type: "function", function: { name, arguments: args } }],
      },
    }],
  });
}

describe("computeTimeline", () => {
  describe("OpenAI protocol", () => {
    it("[UT-BE-TIMELINE-openai-simple] parses simple user-assistant conversation", () => {
      const events = computeTimeline(
        openaiRequest([
          { role: "user", content: "Hello" },
        ]),
        openaiResponse("Hi there!"),
        "openai",
        "/v1/chat/completions",
      );
      expect(events.length).toBeGreaterThanOrEqual(2);
      const userEvent = events.find((e) => e.type === "user-input");
      expect(userEvent).toBeDefined();
      expect(userEvent!.content).toBe("Hello");

      const llmEvent = events.find((e) => e.type === "llm-response");
      expect(llmEvent).toBeDefined();
      expect(llmEvent!.content).toBe("Hi there!");
    });

    it("[UT-BE-TIMELINE-openai-system] parses system prompt", () => {
      const events = computeTimeline(
        openaiRequest([
          { role: "system", content: "You are helpful" },
          { role: "user", content: "Hello" },
        ]),
        openaiResponse("Hi"),
        "openai",
        "/v1/chat/completions",
      );
      const systemEvent = events.find((e) => e.type === "system");
      expect(systemEvent).toBeDefined();
      expect(systemEvent!.content).toBe("You are helpful");
    });

    it("[UT-BE-TIMELINE-openai-tool-call] parses tool call and result", () => {
      const events = computeTimeline(
        openaiRequest([
          { role: "user", content: "What is the weather?" },
          {
            role: "assistant",
            content: null,
            tool_calls: [{ id: "c1", type: "function", function: { name: "get_weather", arguments: '{"city":"NYC"}' } }],
          },
          { role: "tool", tool_call_id: "c1", content: "Sunny, 25C" },
        ]),
        openaiResponse("The weather is sunny"),
        "openai",
        "/v1/chat/completions",
      );
      const toolCalls = events.filter((e) => e.type === "tool-call");
      expect(toolCalls.length).toBeGreaterThanOrEqual(1);
      expect(toolCalls[0].toolName).toBe("get_weather");

      const toolResults = events.filter((e) => e.type === "tool-result");
      expect(toolResults.length).toBeGreaterThanOrEqual(1);
    });

    it("[UT-BE-TIMELINE-openai-json-response] parses non-streaming JSON response", () => {
      const events = computeTimeline(
        openaiRequest([{ role: "user", content: "Hi" }]),
        openaiToolCallResponse("search", '{"q":"test"}'),
        "openai",
        "/v1/chat/completions",
      );
      const toolCalls = events.filter((e) => e.type === "tool-call");
      expect(toolCalls.length).toBeGreaterThanOrEqual(1);
      expect(toolCalls[0].toolName).toBe("search");
      expect(toolCalls[0].toolArgs).toBe('{"q":"test"}');
    });

    it("[UT-BE-TIMELINE-openai-content-array] handles content as array of blocks", () => {
      const events = computeTimeline(
        openaiRequest([
          { role: "user", content: [{ type: "text", text: "Describe this" }, { type: "image_url", image_url: {} }] },
        ]),
        openaiResponse("Nice image"),
        "openai",
        "/v1/chat/completions",
      );
      const userEvent = events.find((e) => e.type === "user-input");
      expect(userEvent).toBeDefined();
      expect(userEvent!.content).toContain("Describe this");
      expect(userEvent!.content).toContain("[图片]");
    });
  });

  describe("Anthropic protocol", () => {
    it("[UT-BE-TIMELINE-anthropic-simple] parses simple user-assistant conversation", () => {
      const body = JSON.stringify({
        model: "claude-3",
        messages: [
          { role: "user", content: "Hello" },
        ],
      });
      const response = JSON.stringify({
        id: "msg_1",
        type: "message",
        role: "assistant",
        content: [{ type: "text", text: "Hi there!" }],
      });
      const events = computeTimeline(body, response, "anthropic", "/v1/messages");
      expect(events.length).toBeGreaterThanOrEqual(2);
      const userEvent = events.find((e) => e.type === "user-input");
      expect(userEvent!.content).toBe("Hello");

      const llmEvent = events.find((e) => e.type === "llm-response");
      expect(llmEvent!.content).toBe("Hi there!");
    });

    it("[UT-BE-TIMELINE-anthropic-system] parses system prompt", () => {
      const body = JSON.stringify({
        model: "claude-3",
        system: "You are a helpful assistant",
        messages: [{ role: "user", content: "Hi" }],
      });
      const response = JSON.stringify({
        content: [{ type: "text", text: "Hello!" }],
      });
      const events = computeTimeline(body, response, "anthropic", "/v1/messages");
      const systemEvent = events.find((e) => e.type === "system");
      expect(systemEvent).toBeDefined();
      expect(systemEvent!.content).toBe("You are a helpful assistant");
    });

    it("[UT-BE-TIMELINE-anthropic-system-array] handles system as array of text blocks", () => {
      const body = JSON.stringify({
        model: "claude-3",
        system: [
          { type: "text", text: "Rule 1" },
          { type: "text", text: "Rule 2" },
        ],
        messages: [{ role: "user", content: "Hi" }],
      });
      const response = JSON.stringify({
        content: [{ type: "text", text: "Got it" }],
      });
      const events = computeTimeline(body, response, "anthropic", "/v1/messages");
      const systemEvent = events.find((e) => e.type === "system");
      expect(systemEvent!.content).toContain("Rule 1");
      expect(systemEvent!.content).toContain("Rule 2");
    });

    it("[UT-BE-TIMELINE-anthropic-tool-use] parses tool use and result", () => {
      const body = JSON.stringify({
        model: "claude-3",
        messages: [
          { role: "user", content: "What is the weather?" },
          {
            role: "assistant",
            content: [{ type: "text", text: "Let me check" }, { type: "tool_use", id: "tu_1", name: "get_weather", input: { city: "NYC" } }],
          },
          {
            role: "user",
            content: [{ type: "tool_result", tool_use_id: "tu_1", content: "Sunny" }],
          },
        ],
      });
      const response = JSON.stringify({
        content: [{ type: "text", text: "It is sunny!" }],
      });
      const events = computeTimeline(body, response, "anthropic", "/v1/messages");
      const toolCalls = events.filter((e) => e.type === "tool-call");
      expect(toolCalls.length).toBeGreaterThanOrEqual(1);
      expect(toolCalls[0].toolName).toBe("get_weather");

      const toolResults = events.filter((e) => e.type === "tool-result");
      expect(toolResults.length).toBeGreaterThanOrEqual(1);
    });

    it("[UT-BE-TIMELINE-anthropic-thinking] parses thinking blocks", () => {
      const body = JSON.stringify({
        model: "claude-3",
        messages: [{ role: "user", content: "Solve this" }],
      });
      const response = JSON.stringify({
        content: [
          { type: "thinking", thinking: "Let me think about this..." },
          { type: "text", text: "The answer is 42" },
        ],
      });
      const events = computeTimeline(body, response, "anthropic", "/v1/messages");
      const thinking = events.find((e) => e.label?.includes("思考"));
      expect(thinking).toBeDefined();
    });
  });

  describe("edge cases", () => {
    it("[UT-BE-TIMELINE-empty-body] returns empty array for empty request body", () => {
      const events = computeTimeline("", "{}", "openai", "/");
      expect(events).toEqual([]);
    });

    it("[UT-BE-TIMELINE-invalid-json] returns empty array for invalid JSON", () => {
      const events = computeTimeline("not json", "not json", "openai", "/");
      expect(events).toEqual([]);
    });

    it("[UT-BE-TIMELINE-unknown-protocol] returns empty for unsupported protocol", () => {
      const events = computeTimeline('{"messages":[]}', "{}", "unknown", "/");
      expect(events).toEqual([]);
    });

    it("[UT-BE-TIMELINE-no-messages] returns empty when no messages array", () => {
      const events = computeTimeline("{}", "{}", "openai", "/");
      expect(events).toEqual([]);
    });
  });
});

describe("generateSequenceDSL", () => {
  it("[UT-BE-TIMELINE-dsl-basic] generates Mermaid sequence diagram from events", () => {
    const events = [
      { type: "system" as const, label: "System Prompt", content: "You are helpful", turnIndex: 0 },
      { type: "user-input" as const, label: "用户输入 (第1轮)", content: "Hello", turnIndex: 1 },
      { type: "llm-response" as const, label: "LLM 响应 (第1轮)", content: "Hi!", turnIndex: 1 },
    ];
    const dsl = generateSequenceDSL(events);
    expect(dsl).toContain("sequenceDiagram");
    expect(dsl).toContain("用户");
    expect(dsl).toContain("LLM");
  });

  it("[UT-BE-TIMELINE-dsl-empty] returns empty string for empty events", () => {
    expect(generateSequenceDSL([])).toBe("");
  });

  it("[UT-BE-TIMELINE-dsl-tool-call] includes tool call sequence", () => {
    const events = [
      { type: "user-input" as const, label: "用户输入 (第1轮)", content: "Weather?", turnIndex: 1 },
      { type: "tool-call" as const, label: "工具调用", content: "get_weather", toolName: "get_weather", toolArgs: '{"city":"NYC"}', turnIndex: 1 },
      { type: "tool-result" as const, label: "工具结果", content: "Sunny", turnIndex: 1 },
    ];
    const dsl = generateSequenceDSL(events);
    expect(dsl).toContain("get_weather");
    expect(dsl).toContain("工具");
    expect(dsl).toContain("Sunny");
  });
});
