import type { ApiType } from "../types.js";

// ==== OpenAI ====

export function buildOpenAIMessage(responseText: string): object {
  return {
    id: `chatcmpl-mock-${Date.now()}`,
    object: "chat.completion",
    created: Math.floor(Date.now() / 1000),
    model: "mock-model",
    choices: [
      {
        index: 0,
        message: { role: "assistant", content: responseText },
        finish_reason: "stop",
      },
    ],
    usage: {
      prompt_tokens: 10,
      completion_tokens: responseText.length || 1,
      total_tokens: 10 + (responseText.length || 1),
    },
  };
}

export function buildOpenAIChunk(char: string): string {
  const chunk = {
    id: "chatcmpl-mock-stream",
    object: "chat.completion.chunk",
    created: Math.floor(Date.now() / 1000),
    model: "mock-model",
    choices: [
      {
        index: 0,
        delta: { content: char },
        finish_reason: null,
      },
    ],
  };
  return `data: ${JSON.stringify(chunk)}\n\n`;
}

export const openAIEndMarker = "data: [DONE]\n\n";

// ==== Anthropic ====

export function buildAnthropicMessage(responseText: string): object {
  return {
    id: `msg_mock_${Date.now()}`,
    type: "message",
    role: "assistant",
    content: [{ type: "text", text: responseText }],
    model: "mock-model",
    stop_reason: "end_turn",
    stop_sequence: null,
    usage: { input_tokens: 10, output_tokens: responseText.length || 1 },
  };
}

export function buildAnthropicStreamStart(): string {
  const msgId = `msg_mock_${Date.now()}`;
  const messageStart = {
    type: "message_start",
    message: {
      id: msgId,
      type: "message",
      role: "assistant",
      content: [],
      model: "mock-model",
      stop_reason: null,
      stop_sequence: null,
      usage: { input_tokens: 10 },
    },
  };
  const contentBlockStart = {
    type: "content_block_start",
    index: 0,
    content_block: { type: "text", text: "" },
  };
  return (
    `data: ${JSON.stringify(messageStart)}\n\n` +
    `data: ${JSON.stringify(contentBlockStart)}\n\n`
  );
}

export function buildAnthropicChunk(char: string): string {
  const chunk = {
    type: "content_block_delta",
    index: 0,
    delta: { type: "text_delta", text: char },
  };
  return `data: ${JSON.stringify(chunk)}\n\n`;
}

export function buildAnthropicStreamEnd(responseText: string): string {
  const contentBlockStop = {
    type: "content_block_stop",
    index: 0,
  };
  const messageDelta = {
    type: "message_delta",
    delta: {
      stop_reason: "end_turn",
      stop_sequence: null,
    },
    usage: { output_tokens: responseText.length || 1 },
  };
  const messageStop = { type: "message_stop" };
  return (
    `data: ${JSON.stringify(contentBlockStop)}\n\n` +
    `data: ${JSON.stringify(messageDelta)}\n\n` +
    `data: ${JSON.stringify(messageStop)}\n\n`
  );
}

// ==== Helpers ====

export function getStreamHeaders(): Record<string, string> {
  return {
    "Content-Type": "text/event-stream",
    "Cache-Control": "no-cache",
    Connection: "keep-alive",
  };
}

export function buildFullResponse(
  responseText: string,
  apiType: ApiType,
): object {
  return apiType === "openai"
    ? buildOpenAIMessage(responseText)
    : buildAnthropicMessage(responseText);
}

export function detectApiType(pathname: string): ApiType {
  return pathname === "/v1/messages" ? "anthropic" : "openai";
}

// ==== Legacy SSE (hardcoded 5-chunk for /sse* backward compat) ====

export const LEGACY_SSE_EVENTS = [
  'data: {"id":"chatcmpl-mock","object":"chat.completion.chunk","choices":[{"index":0,"delta":{"role":"assistant","content":""},"finish_reason":null}]}\n\n',
  'data: {"id":"chatcmpl-mock","object":"chat.completion.chunk","choices":[{"index":0,"delta":{"content":"Hello"},"finish_reason":null}]}\n\n',
  'data: {"id":"chatcmpl-mock","object":"chat.completion.chunk","choices":[{"index":0,"delta":{"content":" world"},"finish_reason":null}]}\n\n',
  'data: {"id":"chatcmpl-mock","object":"chat.completion.chunk","choices":[{"index":0,"delta":{},"finish_reason":"stop"}]}\n\n',
  "data: [DONE]\n\n",
];

export const LEGACY_DEFAULT_RESPONSE = {
  id: "chatcmpl-mock",
  object: "chat.completion",
  created: Math.floor(Date.now() / 1000),
  model: "mock-model",
  choices: [
    {
      index: 0,
      message: { role: "assistant", content: "Mock response from upstream" },
      finish_reason: "stop",
    },
  ],
  usage: { prompt_tokens: 10, completion_tokens: 20, total_tokens: 30 },
};

export const sleep = (ms: number) =>
  new Promise<void>((resolve) => setTimeout(resolve, ms));
