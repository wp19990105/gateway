import { describe, it, expect } from 'vitest';
import { reconstructStream, isStreamingResponse } from '../../src/utils/streamReconstruction';

// ============================================================
// reconstructStream
// ============================================================

describe('reconstructStream', () => {
  describe('empty / non-SSE input', () => {
    it('[UT-SR-empty-body] returns null for empty body', () => {
      const result = reconstructStream('');
      expect(result.json).toBeNull();
      expect(result.protocol).toBe('unknown');
      expect(result.errors).toContain('Empty body');
    });

    it('[UT-SR-plain-json] parses plain JSON as-is', () => {
      const result = reconstructStream('{"foo":"bar"}');
      expect(result.json).toEqual({ foo: 'bar' });
      expect(result.protocol).toBe('unknown');
      expect(result.incomplete).toBe(false);
    });

    it('[UT-SR-no-events] returns error when no SSE events found', () => {
      const result = reconstructStream('just some text\nnot sse\n');
      expect(result.json).toBeNull();
      expect(result.errors).toContain('No SSE events found');
    });
  });

  describe('protocol detection by path', () => {
    it('[UT-SR-detect-openai-path] detects OpenAI via /chat/completions path', () => {
      const body = 'data: {"object":"chat.completion.chunk","choices":[{"delta":{"content":"Hello"},"index":0}]}\n\n';
      const result = reconstructStream(body, '/gateway/abc/v1/chat/completions');
      expect(result.protocol).toBe('openai');
    });

    it('[UT-SR-detect-anthropic-path] detects Anthropic via /messages path', () => {
      const body = 'data: {"type":"message_start","message":{"id":"msg_1","model":"claude-3"}}\n\n';
      const result = reconstructStream(body, '/gateway/abc/v1/messages');
      expect(result.protocol).toBe('anthropic');
    });
  });

  describe('protocol detection by content', () => {
    it('[UT-SR-detect-openai-content] detects OpenAI by chunk shape', () => {
      const body =
        'data: {"id":"chatcmpl-123","object":"chat.completion.chunk","created":1700000000,"model":"gpt-4","choices":[{"index":0,"delta":{"role":"assistant","content":""},"finish_reason":null}]}\n\n' +
        'data: {"id":"chatcmpl-123","object":"chat.completion.chunk","created":1700000000,"model":"gpt-4","choices":[{"index":0,"delta":{"content":"Hello"},"finish_reason":null}]}\n\n' +
        'data: {"id":"chatcmpl-123","object":"chat.completion.chunk","created":1700000000,"model":"gpt-4","choices":[{"index":0,"delta":{},"finish_reason":"stop"}],"usage":{"prompt_tokens":10,"completion_tokens":1,"total_tokens":11}}\n\n';

      const result = reconstructStream(body);
      expect(result.protocol).toBe('openai');
      expect(result.json).not.toBeNull();
      expect(result.json!.id).toBe('chatcmpl-123');
      expect(result.json!.model).toBe('gpt-4');
    });

    it('[UT-SR-detect-anthropic-content] detects Anthropic by event types', () => {
      const body =
        'event: message_start\ndata: {"type":"message_start","message":{"id":"msg_1","model":"claude-3","role":"assistant"}}\n\n' +
        'event: content_block_start\ndata: {"type":"content_block_start","index":0,"content_block":{"type":"text","text":""}}\n\n' +
        'event: content_block_delta\ndata: {"type":"content_block_delta","index":0,"delta":{"type":"text_delta","text":"Hello"}}\n\n' +
        'event: content_block_stop\ndata: {"type":"content_block_stop","index":0}\n\n' +
        'event: message_delta\ndata: {"type":"message_delta","delta":{"stop_reason":"end_turn"}}\n\n' +
        'event: message_stop\ndata: {"type":"message_stop"}\n\n';

      const result = reconstructStream(body);
      expect(result.protocol).toBe('anthropic');
      expect(result.json).not.toBeNull();
      expect(result.json!.id).toBe('msg_1');
      expect(result.json!.model).toBe('claude-3');
    });
  });

  describe('OpenAI reconstruction', () => {
    it('[UT-SR-openai-simple] reconstructs simple text completion', () => {
      const body =
        'data: {"id":"chatcmpl-001","object":"chat.completion.chunk","created":1,"model":"gpt-4","choices":[{"index":0,"delta":{"role":"assistant","content":""},"finish_reason":null}]}\n\n' +
        'data: {"id":"chatcmpl-001","object":"chat.completion.chunk","created":1,"model":"gpt-4","choices":[{"index":0,"delta":{"content":"Hello"},"finish_reason":null}]}\n\n' +
        'data: {"id":"chatcmpl-001","object":"chat.completion.chunk","created":1,"model":"gpt-4","choices":[{"index":0,"delta":{"content":" world"},"finish_reason":null}]}\n\n' +
        'data: {"id":"chatcmpl-001","object":"chat.completion.chunk","created":1,"model":"gpt-4","choices":[{"index":0,"delta":{},"finish_reason":"stop"}]}\n\n';

      const result = reconstructStream(body);
      expect(result.protocol).toBe('openai');
      expect(result.incomplete).toBe(false);

      const choices = result.json!.choices as Array<{ message: { content: string } }>;
      expect(choices).toHaveLength(1);
      expect(choices[0].message.content).toBe('Hello world');
    });

    it('[UT-SR-openai-tool-calls] reconstructs tool calls', () => {
      const body =
        'data: {"id":"chatcmpl-002","object":"chat.completion.chunk","created":1,"model":"gpt-4","choices":[{"index":0,"delta":{"role":"assistant","content":null,"tool_calls":[{"index":0,"id":"call_1","type":"function","function":{"name":"get_weather","arguments":""}}]},"finish_reason":null}]}\n\n' +
        'data: {"id":"chatcmpl-002","object":"chat.completion.chunk","created":1,"model":"gpt-4","choices":[{"index":0,"delta":{"tool_calls":[{"index":0,"function":{"arguments":"{\\"city\\""}}]},"finish_reason":null}]}\n\n' +
        'data: {"id":"chatcmpl-002","object":"chat.completion.chunk","created":1,"model":"gpt-4","choices":[{"index":0,"delta":{"tool_calls":[{"index":0,"function":{"arguments":":\\"Beijing\\"}"}}]},"finish_reason":null}]}\n\n' +
        'data: {"id":"chatcmpl-002","object":"chat.completion.chunk","created":1,"model":"gpt-4","choices":[{"index":0,"delta":{},"finish_reason":"tool_calls"}]}\n\n';

      const result = reconstructStream(body);
      expect(result.protocol).toBe('openai');
      expect(result.incomplete).toBe(false);

      const choices = result.json!.choices as Array<{
        message: { tool_calls: Array<{ function: { name: string; arguments: string } }> };
      }>;
      expect(choices[0].message.tool_calls).toHaveLength(1);
      expect(choices[0].message.tool_calls[0].function.name).toBe('get_weather');
      expect(choices[0].message.tool_calls[0].function.arguments).toBe('{"city":"Beijing"}');
    });

    it('[UT-SR-openai-multi-choices] handles multiple choices', () => {
      const body =
        'data: {"id":"chatcmpl-003","object":"chat.completion.chunk","created":1,"model":"gpt-4","choices":[{"index":0,"delta":{"role":"assistant","content":"A"},"finish_reason":null},{"index":1,"delta":{"role":"assistant","content":"B"},"finish_reason":null}]}\n\n';

      const result = reconstructStream(body);
      const choices = result.json!.choices as Array<{ index: number; message: { content: string } }>;
      expect(choices).toHaveLength(2);
      expect(choices[0].message.content).toBe('A');
      expect(choices[1].message.content).toBe('B');
    });

    it('[UT-SR-openai-invalid-json] marks incomplete on parse errors', () => {
      const body =
        'data: {"id":"chatcmpl-001","object":"chat.completion.chunk","choices":[{"delta":{"content":"ok"}}]}\n\n' +
        'data: not-valid-json\n\n';

      const result = reconstructStream(body);
      expect(result.protocol).toBe('openai');
      expect(result.incomplete).toBe(true);
      expect(result.errors.length).toBeGreaterThan(0);
    });
  });

  describe('Anthropic reconstruction', () => {
    it('[UT-SR-anthropic-simple] reconstructs simple text message', () => {
      const body =
        'event: message_start\ndata: {"type":"message_start","message":{"id":"msg_1","model":"claude-3","role":"assistant"}}\n\n' +
        'event: content_block_start\ndata: {"type":"content_block_start","index":0,"content_block":{"type":"text","text":""}}\n\n' +
        'event: content_block_delta\ndata: {"type":"content_block_delta","index":0,"delta":{"type":"text_delta","text":"Hello"}}\n\n' +
        'event: content_block_delta\ndata: {"type":"content_block_delta","index":0,"delta":{"type":"text_delta","text":" Claude"}}\n\n' +
        'event: content_block_stop\ndata: {"type":"content_block_stop","index":0}\n\n' +
        'event: message_delta\ndata: {"type":"message_delta","delta":{"stop_reason":"end_turn"}}\n\n' +
        'event: message_stop\ndata: {"type":"message_stop"}\n\n';

      const result = reconstructStream(body);
      expect(result.protocol).toBe('anthropic');
      expect(result.incomplete).toBe(false);
      expect(result.json!.id).toBe('msg_1');
      expect(result.json!.model).toBe('claude-3');
      expect(result.json!.stop_reason).toBe('end_turn');

      const content = result.json!.content as Array<{ type: string; text: string }>;
      expect(content).toHaveLength(1);
      expect(content[0].type).toBe('text');
      expect(content[0].text).toBe('Hello Claude');
    });

    it('[UT-SR-anthropic-thinking] reconstructs thinking blocks', () => {
      const body =
        'event: message_start\ndata: {"type":"message_start","message":{"id":"msg_2","model":"claude-3","role":"assistant"}}\n\n' +
        'event: content_block_start\ndata: {"type":"content_block_start","index":0,"content_block":{"type":"thinking","thinking":"Let me think","signature":""}}\n\n' +
        'event: content_block_delta\ndata: {"type":"content_block_delta","index":0,"delta":{"type":"thinking_delta","thinking":" about this"}}\n\n' +
        'event: content_block_delta\ndata: {"type":"content_block_delta","index":0,"delta":{"type":"signature_delta","signature":"sig123"}}\n\n' +
        'event: message_stop\ndata: {"type":"message_stop"}\n\n';

      const result = reconstructStream(body);
      const content = result.json!.content as Array<{ type: string; thinking: string; signature: string }>;
      expect(content).toHaveLength(1);
      expect(content[0].type).toBe('thinking');
      expect(content[0].thinking).toBe('Let me think about this');
      expect(content[0].signature).toBe('sig123');
    });

    it('[UT-SR-anthropic-tool-use] reconstructs tool use with parsed input', () => {
      const body =
        'event: message_start\ndata: {"type":"message_start","message":{"id":"msg_3","model":"claude-3","role":"assistant"}}\n\n' +
        'event: content_block_start\ndata: {"type":"content_block_start","index":0,"content_block":{"type":"tool_use","id":"toolu_1","name":"get_weather","input":{}}}\n\n' +
        'event: content_block_delta\ndata: {"type":"content_block_delta","index":0,"delta":{"type":"input_json_delta","partial_json":"{\\"city\\":\\"Beijing\\"}"}}\n\n' +
        'event: message_stop\ndata: {"type":"message_stop"}\n\n';

      const result = reconstructStream(body);
      const content = result.json!.content as Array<{ type: string; name: string; input: unknown }>;
      expect(content).toHaveLength(1);
      expect(content[0].type).toBe('tool_use');
      expect(content[0].name).toBe('get_weather');
      expect(content[0].input).toEqual({ city: 'Beijing' });
    });

    it('[UT-SR-anthropic-no-message-stop] marks incomplete without message_stop', () => {
      const body =
        'event: message_start\ndata: {"type":"message_start","message":{"id":"msg_4","model":"claude-3"}}\n\n' +
        'event: content_block_start\ndata: {"type":"content_block_start","index":0,"content_block":{"type":"text","text":"Hi"}}\n\n';

      const result = reconstructStream(body);
      expect(result.incomplete).toBe(true);
    });

    it('[UT-SR-anthropic-ping] ignores ping events', () => {
      const body =
        'event: message_start\ndata: {"type":"message_start","message":{"id":"msg_5","model":"claude-3"}}\n\n' +
        'event: ping\ndata: {"type":"ping"}\n\n' +
        'event: content_block_start\ndata: {"type":"content_block_start","index":0,"content_block":{"type":"text","text":"Hi"}}\n\n' +
        'event: message_stop\ndata: {"type":"message_stop"}\n\n';

      const result = reconstructStream(body);
      expect(result.incomplete).toBe(false);

      const content = result.json!.content as Array<{ text: string }>;
      expect(content).toHaveLength(1);
      expect(content[0].text).toBe('Hi');
    });
  });
});

// ============================================================
// isStreamingResponse
// ============================================================

describe('isStreamingResponse', () => {
  it('[UT-SR-is-streaming-ct] detects text/event-stream content-type', () => {
    expect(isStreamingResponse('{"content-type":"text/event-stream"}')).toBe(true);
  });

  it('[UT-SR-is-streaming-ct-case] detects Content-Type with different case', () => {
    expect(isStreamingResponse('{"Content-Type":"text/event-stream"}')).toBe(true);
  });

  it('[UT-SR-is-streaming-body] detects SSE data lines in body', () => {
    expect(isStreamingResponse('{"content-type":"application/json"}', 'data: {"choices":[]}\n\n')).toBe(true);
  });

  it('[UT-SR-is-not-streaming] returns false for non-streaming response', () => {
    expect(isStreamingResponse('{"content-type":"application/json"}', '{"choices":[]}')).toBe(false);
  });

  it('[UT-SR-is-streaming-no-body] returns false without body evidence', () => {
    expect(isStreamingResponse('{"content-type":"application/json"}')).toBe(false);
  });

  it('[UT-SR-is-streaming-bad-headers] handles unparseable headers gracefully', () => {
    expect(isStreamingResponse('not-json', 'data: {"choices":[]}\n\n')).toBe(true);
  });
});
