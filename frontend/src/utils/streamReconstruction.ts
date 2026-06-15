// ============================================================
// 流式响应还原（Stream Reconstruction）
// 将 SSE 流式响应还原为 OpenAI / Anthropic 官方非流式结构
// ============================================================

// --- SSE 事件 ---

interface SSEEvent {
  event?: string; // 事件类型（如 message_start）
  data: string; // data: 后面的 JSON 字符串
  raw: string; // 原始事件块
}

// --- OpenAI 结构 ---

interface OpenAIToolCall {
  id: string;
  type: 'function';
  function: {
    name: string;
    arguments: string; // 不自动 JSON.parse，与 OpenAI 协议一致
  };
}

interface OpenAIChoice {
  index: number;
  message: {
    role: string;
    content: string | null;
    tool_calls?: OpenAIToolCall[];
  };
  finish_reason: string | null;
}

interface OpenAIReconstructed {
  id: string;
  object: 'chat.completion';
  created: number;
  model: string;
  system_fingerprint?: string;
  choices: OpenAIChoice[];
  usage?: Record<string, number>;
  _incomplete?: boolean;
}

// --- Anthropic 结构 ---

interface AnthropicContentBlock {
  type: string;
  text?: string;
  thinking?: string;
  signature?: string;
  id?: string;
  name?: string;
  input?: unknown;
  [key: string]: unknown;
}

interface AnthropicReconstructed {
  id: string;
  type: 'message';
  role: string;
  content: AnthropicContentBlock[];
  model: string;
  stop_reason: string | null;
  stop_sequence?: string | null;
  usage?: Record<string, number>;
  _incomplete?: boolean;
}

// --- 还原结果 ---

export interface StreamReconstructionResult {
  json: Record<string, unknown> | null;
  protocol: 'openai' | 'anthropic' | 'unknown';
  incomplete: boolean;
  errors: string[];
}

// ============================================================
// SSE 解析
// ============================================================

function parseSSE(body: string): SSEEvent[] {
  if (!body) return [];

  const normalized = body.replace(/\r\n/g, '\n');
  const eventBlocks = normalized.split(/\n\n/);
  const events: SSEEvent[] = [];

  for (const block of eventBlocks) {
    if (!block.trim()) continue;

    const lines = block.split('\n');
    let eventType: string | undefined;
    let dataContent = '';

    for (const line of lines) {
      if (line.startsWith('event: ')) {
        eventType = line.slice(7).trim();
      } else if (line.startsWith('data: ')) {
        const value = line.slice(6);
        if (value === '[DONE]') {
          // 流结束标记，不是数据事件
          continue;
        }
        dataContent = value;
      }
    }

    if (dataContent) {
      events.push({
        event: eventType,
        data: dataContent,
        raw: block,
      });
    }
  }

  return events;
}

// ============================================================
// 协议检测
// ============================================================

function detectProtocol(
  events: SSEEvent[],
  path?: string
): 'openai' | 'anthropic' | 'unknown' {
  // 通过请求路径判断
  if (path) {
    if (path.includes('/chat/completions')) return 'openai';
    if (path.includes('/messages')) return 'anthropic';
  }

  // 通过第一个可解析的事件判断
  for (const event of events) {
    try {
      const data = JSON.parse(event.data);
      // OpenAI chunk 特征
      if (data.object === 'chat.completion.chunk' || Array.isArray(data.choices)) {
        return 'openai';
      }
      // Anthropic 事件特征
      if (
        data.type === 'message_start' ||
        data.type === 'content_block_start' ||
        data.type === 'content_block_delta'
      ) {
        return 'anthropic';
      }
    } catch {
      continue;
    }
  }

  return 'unknown';
}

// ============================================================
// OpenAI Stream → 非流式结构
// ============================================================

function reconstructOpenAI(
  events: SSEEvent[]
): { result: OpenAIReconstructed; errors: string[]; incomplete: boolean } {
  let id = '';
  let created = 0;
  let model = '';
  let systemFingerprint: string | undefined;
  let usage: Record<string, number> | undefined;
  const errors: string[] = [];

  // choices 按 index 维护
  const choicesMap = new Map<
    number,
    {
      index: number;
      message: {
        role: string;
        content: string | null;
        tool_calls?: OpenAIToolCall[];
      };
      finish_reason: string | null;
      // 每个 choice 内部的 tool call 按 index 合并
      toolCallMap: Map<number, OpenAIToolCall>;
    }
  >();

  for (const sseEvent of events) {
    if (!sseEvent.data) continue;

    let data: Record<string, unknown>;
    try {
      data = JSON.parse(sseEvent.data);
    } catch {
      errors.push(`JSON parse error in chunk: ${sseEvent.data.slice(0, 100)}`);
      continue;
    }

    // 跳过非 chunk 对象（只在 usage chunk 中没有 choices）
    if (!data.choices && !data.usage) continue;

    // 从第一个有值的 chunk 提取元信息
    if (data.id && !id) id = String(data.id);
    if (data.created && !created) created = Number(data.created);
    if (data.model && !model) model = String(data.model);
    if (data.system_fingerprint && !systemFingerprint) {
      systemFingerprint = String(data.system_fingerprint);
    }

    // 处理 choices
    const choices = data.choices as Array<Record<string, unknown>> | undefined;
    if (choices) {
      for (const choice of choices) {
        const idx = choice.index as number;

        // 初始化 choice
        if (!choicesMap.has(idx)) {
          choicesMap.set(idx, {
            index: idx,
            message: { role: 'assistant', content: null },
            finish_reason: null,
            toolCallMap: new Map(),
          });
        }
        const ch = choicesMap.get(idx)!;
        const delta = (choice.delta as Record<string, unknown>) ?? {};

        // role（通常只在第一个 chunk 出现）
        if (delta.role && !ch.message.role) {
          ch.message.role = String(delta.role);
        }

        // content 累积拼接
        if (delta.content != null) {
          ch.message.content =
            (ch.message.content ?? '') + String(delta.content);
        }

        // tool_calls 按 index merge
        const deltaToolCalls = delta.tool_calls as
          | Array<Record<string, unknown>>
          | undefined;
        if (deltaToolCalls) {
          for (const tc of deltaToolCalls) {
            const tcIdx = tc.index as number;
            if (!ch.toolCallMap.has(tcIdx)) {
              ch.toolCallMap.set(tcIdx, {
                id: tc.id ? String(tc.id) : '',
                type: 'function',
                function: { name: '', arguments: '' },
              });
            }
            const entry = ch.toolCallMap.get(tcIdx)!;
            if (tc.id) entry.id = String(tc.id);
            const fn = tc.function as Record<string, unknown> | undefined;
            if (fn) {
              if (fn.name) entry.function.name += String(fn.name);
              if (fn.arguments != null) {
                entry.function.arguments += String(fn.arguments);
              }
            }
          }
        }

        // finish_reason（来自最后一个有值的 chunk）
        if (choice.finish_reason != null) {
          ch.finish_reason = String(choice.finish_reason);
        }
      }
    }

    // usage
    if (data.usage) {
      usage = data.usage as Record<string, number>;
    }
  }

  // 将 toolCallMap 转为数组写入 choices
  for (const [, ch] of choicesMap) {
    if (ch.toolCallMap.size > 0) {
      ch.message.tool_calls = Array.from(ch.toolCallMap.values());
    }
  }

  // 按 index 排序
  const sortedChoices = Array.from(choicesMap.values()).sort(
    (a, b) => a.index - b.index
  );

  // 构建结果
  const result: OpenAIReconstructed = {
    id: id || '',
    object: 'chat.completion',
    created,
    model,
    choices: sortedChoices.map((ch) => ({
      index: ch.index,
      message: ch.message,
      finish_reason: ch.finish_reason,
    })),
  };

  if (systemFingerprint) {
    result.system_fingerprint = systemFingerprint;
  }
  if (usage) {
    result.usage = usage;
  }

  // 完整性判断：没有 id 说明根本没解析到内容
  const incomplete = !id || errors.length > 0;

  return { result, errors, incomplete };
}

// ============================================================
// Anthropic Stream → 非流式结构
// ============================================================

function reconstructAnthropic(
  events: SSEEvent[]
): {
  result: AnthropicReconstructed;
  errors: string[];
  incomplete: boolean;
} {
  let messageId = '';
  let messageModel = '';
  let messageRole = 'assistant';
  let stopReason: string | null = null;
  let stopSequence: string | null = null;
  let usage: Record<string, number> | undefined;
  const errors: string[] = [];
  let seenMessageStop = false;

  // content blocks 按 index 维护
  const blocks: AnthropicContentBlock[] = [];

  for (const sseEvent of events) {
    if (!sseEvent.data) continue;

    let data: Record<string, unknown>;
    try {
      data = JSON.parse(sseEvent.data);
    } catch {
      errors.push(
        `JSON parse error in event: ${sseEvent.data.slice(0, 100)}`
      );
      continue;
    }

    const eventType = data.type as string | undefined;

    switch (eventType) {
      case 'message_start': {
        const msg = data.message as Record<string, unknown> | undefined;
        if (msg) {
          messageId = String(msg.id ?? '');
          messageModel = String(msg.model ?? '');
          if (msg.role) messageRole = String(msg.role);
          if (msg.usage) usage = msg.usage as Record<string, number>;
        }
        break;
      }

      case 'content_block_start': {
        const idx = data.index as number;
        const cb = data.content_block as Record<string, unknown> | undefined;
        if (!cb) break;

        while (blocks.length <= idx) {
          blocks.push({ type: '' });
        }

        if (cb.type === 'text') {
          blocks[idx] = { type: 'text', text: String(cb.text ?? '') };
        } else if (cb.type === 'thinking') {
          blocks[idx] = {
            type: 'thinking',
            thinking: String(cb.thinking ?? ''),
            signature: '',
          };
        } else if (cb.type === 'tool_use') {
          blocks[idx] = {
            type: 'tool_use',
            id: String(cb.id ?? ''),
            name: String(cb.name ?? ''),
            input: '' as unknown, // 先存字符串，结束时尝试 parse
          };
        } else {
          // 未知 block 类型，保留全部字段（兼容未来扩展）
          blocks[idx] = { ...cb } as AnthropicContentBlock;
        }
        break;
      }

      case 'content_block_delta': {
        const idx = data.index as number;
        const delta = data.delta as Record<string, unknown> | undefined;
        const block = blocks[idx];
        if (!block || !delta) break;

        const deltaType = delta.type as string;

        if (deltaType === 'text_delta') {
          block.text = (block.text ?? '') + String(delta.text ?? '');
        } else if (deltaType === 'thinking_delta') {
          block.thinking =
            (block.thinking ?? '') + String(delta.thinking ?? '');
        } else if (deltaType === 'signature_delta') {
          block.signature =
            (block.signature ?? '') + String(delta.signature ?? '');
        } else if (deltaType === 'input_json_delta') {
          if (block.type === 'tool_use') {
            const current = typeof block.input === 'string' ? block.input : '';
            block.input = current + String(delta.partial_json ?? '');
          }
        }
        // 未知 delta type：忽略，保留原始 block 已有的字段
        break;
      }

      case 'content_block_stop': {
        // content block 结束信号，无需额外操作
        break;
      }

      case 'message_delta': {
        const delta = data.delta as Record<string, unknown> | undefined;
        if (delta) {
          if (delta.stop_reason != null)
            stopReason = String(delta.stop_reason);
          if (delta.stop_sequence != null)
            stopSequence = String(delta.stop_sequence);
        }
        if (data.usage) {
          usage = data.usage as Record<string, number>;
        }
        break;
      }

      case 'message_stop': {
        seenMessageStop = true;
        break;
      }

      case 'ping':
        // 心跳，忽略
        break;
    }
  }

  // 后处理：尝试将 tool_use 的 input 从字符串 parse 为对象
  let hasToolInputError = false;
  for (const block of blocks) {
    if (block.type === 'tool_use' && typeof block.input === 'string') {
      const inputStr = block.input;
      if (inputStr) {
        try {
          block.input = JSON.parse(inputStr);
        } catch {
          errors.push(
            `Tool use input parse failed for block: ${block.name ?? '(unknown)'}`
          );
          hasToolInputError = true;
          // 保留原始字符串，不替换
        }
      } else {
        block.input = {};
      }
    }
  }

  // 清理空占位 block
  const content = blocks.filter(
    (b) => b && b.type !== '' && Object.keys(b).length > 1
  );

  const result: Record<string, unknown> = {
    id: messageId,
    type: 'message',
    role: messageRole,
    content,
    model: messageModel,
    stop_reason: stopReason,
  };

  if (stopSequence != null) {
    result.stop_sequence = stopSequence;
  }
  if (usage) {
    result.usage = usage;
  }

  const incomplete =
    !seenMessageStop || errors.length > 0 || !messageId || hasToolInputError;

  return {
    result: result as unknown as AnthropicReconstructed,
    errors,
    incomplete,
  };
}

// ============================================================
// 主入口：流式响应还原
// ============================================================

export function reconstructStream(
  body: string,
  path?: string
): StreamReconstructionResult {
  if (!body) {
    return {
      json: null,
      protocol: 'unknown',
      incomplete: false,
      errors: ['Empty body'],
    };
  }

  const events = parseSSE(body);

  if (events.length === 0) {
    // 尝试直接解析为 JSON（可能已经是非流式响应）
    try {
      const parsed = JSON.parse(body);
      if (typeof parsed === 'object' && parsed !== null) {
        return {
          json: parsed as Record<string, unknown>,
          protocol: 'unknown',
          incomplete: false,
          errors: [],
        };
      }
    } catch {
      // 不是 JSON，继续
    }
    return {
      json: null,
      protocol: 'unknown',
      incomplete: false,
      errors: ['No SSE events found'],
    };
  }

  const protocol = detectProtocol(events, path);

  if (protocol === 'openai') {
    const { result, errors, incomplete } = reconstructOpenAI(events);
    const json = { ...(result as unknown as Record<string, unknown>) };
    if (incomplete) {
      json._incomplete = true;
    }
    return { json, protocol, incomplete, errors };
  }

  if (protocol === 'anthropic') {
    const { result, errors, incomplete } = reconstructAnthropic(events);
    const json = { ...(result as unknown as Record<string, unknown>) };
    if (incomplete) {
      json._incomplete = true;
    }
    return { json, protocol, incomplete, errors };
  }

  // 未知协议：返回解析到的 SSE 事件列表供调试
  return {
    json: {
      _protocol: 'unknown',
      _eventCount: events.length,
      _events: events.map((e) => ({
        event: e.event,
        dataPreview: e.data.slice(0, 200),
      })),
    },
    protocol: 'unknown',
    incomplete: true,
    errors: ['Unknown protocol, could not reconstruct'],
  };
}

// ============================================================
// 流式响应检测
// ============================================================

export function isStreamingResponse(
  headersJson: string,
  body?: string
): boolean {
  // 1. 优先判断 Response Header 的 Content-Type
  try {
    const obj = JSON.parse(headersJson);
    const ct = (
      (obj['content-type'] as string) ||
      (obj['Content-Type'] as string) ||
      ''
    ).toLowerCase();
    if (ct.includes('text/event-stream')) {
      return true;
    }
  } catch {
    // header parse 失败，继续 fallback
  }

  // 2. Body 内容兜底：检测 SSE data: 行（支持开头和换行后的 data:）
  if (body) {
    const normalized = body.replace(/\r\n/g, '\n');
    if (/(^|\n)data:\s*\{/m.test(normalized)) {
      return true;
    }
  }

  return false;
}
