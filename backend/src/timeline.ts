// ============================================================
// Timeline 事件模型
// ============================================================

export interface TimelineEvent {
  type: 'system' | 'user-input' | 'llm-response' | 'tool-call' | 'tool-result';
  label: string;
  content: string;
  toolName?: string;
  toolArgs?: string;
  turnIndex: number;
}

// ============================================================
// 主入口
// ============================================================

export function computeTimeline(
  requestBody: string,
  responseBody: string,
  protocol: string,
  path: string,
): TimelineEvent[] {
  const proto = protocol.toLowerCase();
  let events: TimelineEvent[] = [];

  try {
    const reqBody = JSON.parse(requestBody || '{}');

    if (proto === 'openai') {
      events = parseOpenAI(reqBody, responseBody, path);
    } else if (proto === 'anthropic') {
      events = parseAnthropic(reqBody, responseBody, path);
    }
  } catch {
    return [];
  }

  return events;
}

// ============================================================
// OpenAI 协议解析
// ============================================================

function parseOpenAI(
  reqBody: Record<string, unknown>,
  responseBody: string,
  path: string,
): TimelineEvent[] {
  const events: TimelineEvent[] = [];
  const messages = reqBody.messages as Array<Record<string, unknown>> | undefined;
  if (!messages?.length) return events;

  let turnIndex = 0;

  for (const msg of messages) {
    const role = msg.role as string;

    if (role === 'system') {
      events.push({
        type: 'system',
        label: 'System Prompt',
        content: stringifyContent(msg.content),
        turnIndex,
      });
      continue;
    }

    if (role === 'user') {
      turnIndex++;
      const content = stringifyContent(msg.content);
      if (content) {
        events.push({
          type: 'user-input',
          label: `用户输入 (第${turnIndex}轮)`,
          content,
          turnIndex,
        });
      }
      continue;
    }

    if (role === 'assistant') {
      const content = stringifyContent(msg.content);
      const toolCalls = msg.tool_calls as Array<Record<string, unknown>> | undefined;

      if (content) {
        events.push({
          type: 'llm-response',
          label: `LLM 响应 (第${turnIndex}轮)`,
          content,
          turnIndex,
        });
      }

      if (toolCalls?.length) {
        for (const tc of toolCalls) {
          const fn = tc.function as Record<string, unknown> | undefined;
          events.push({
            type: 'tool-call',
            label: '工具调用',
            content: fn?.name ? String(fn.name) : '(unknown)',
            toolName: fn?.name ? String(fn.name) : undefined,
            toolArgs: fn?.arguments ? String(fn.arguments) : undefined,
            turnIndex,
          });
        }
      }
      continue;
    }

    if (role === 'tool') {
      const toolCallId = msg.tool_call_id as string | undefined;
      events.push({
        type: 'tool-result',
        label: `工具结果${toolCallId ? ` (${toolCallId.slice(0, 8)}...)` : ''}`,
        content: stringifyContent(msg.content),
        turnIndex,
      });
    }
  }

  // 解析响应体
  const respEvents = parseOpenAIResponse(responseBody, path, turnIndex);
  events.push(...respEvents);

  return events;
}

function parseOpenAIResponse(
  responseBody: string,
  _path: string,
  turnIndex: number,
): TimelineEvent[] {
  const events: TimelineEvent[] = [];

  try {
    const parsed = safeJsonParse(responseBody);
    if (parsed) {
      extractOpenAIChoices(parsed, events, turnIndex);
      return events;
    }

    // 非 JSON（SSE 流式响应），尝试还原
    const reconstructed = reconstructOpenAIStream(responseBody);
    if (reconstructed) {
      extractOpenAIChoices(reconstructed, events, turnIndex);
    }
  } catch {
    // ignore
  }

  return events;
}

function extractOpenAIChoices(
  parsed: Record<string, unknown>,
  events: TimelineEvent[],
  turnIndex: number,
): void {
  const choices = parsed.choices as Array<Record<string, unknown>> | undefined;
  if (!choices?.length) return;

  for (const choice of choices) {
    const message = choice.message as Record<string, unknown> | undefined;
    if (!message) continue;

    const content = stringifyContent(message.content);
    if (content) {
      events.push({
        type: 'llm-response',
        label: `LLM 响应 (第${turnIndex}轮)`,
        content,
        turnIndex,
      });
    }

    const toolCalls = message.tool_calls as Array<Record<string, unknown>> | undefined;
    if (toolCalls?.length) {
      for (const tc of toolCalls) {
        const fn = tc.function as Record<string, unknown> | undefined;
        events.push({
          type: 'tool-call',
          label: '工具调用',
          content: fn?.name ? String(fn.name) : '(unknown)',
          toolName: fn?.name ? String(fn.name) : undefined,
          toolArgs: fn?.arguments ? String(fn.arguments) : undefined,
          turnIndex,
        });
      }
    }
  }
}

// ============================================================
// Anthropic 协议解析
// ============================================================

function parseAnthropic(
  reqBody: Record<string, unknown>,
  responseBody: string,
  path: string,
): TimelineEvent[] {
  const events: TimelineEvent[] = [];

  // System prompt
  const systemPrompt = reqBody.system;
  if (typeof systemPrompt === 'string' && systemPrompt) {
    events.push({
      type: 'system',
      label: 'System Prompt',
      content: systemPrompt,
      turnIndex: 0,
    });
  } else if (Array.isArray(systemPrompt)) {
    const text = (systemPrompt as Array<Record<string, unknown>>)
      .filter((b) => b.type === 'text')
      .map((b) => String(b.text ?? ''))
      .join('\n');
    if (text) {
      events.push({
        type: 'system',
        label: 'System Prompt',
        content: text,
        turnIndex: 0,
      });
    }
  }

  const messages = reqBody.messages as Array<Record<string, unknown>> | undefined;
  if (!messages?.length) return events;

  let turnIndex = 0;

  for (const msg of messages) {
    const role = msg.role as string;

    if (role === 'user') {
      turnIndex++;
      const content = msg.content;

      if (typeof content === 'string' && content) {
        events.push({
          type: 'user-input',
          label: `用户输入 (第${turnIndex}轮)`,
          content,
          turnIndex,
        });
      } else if (Array.isArray(content)) {
        const blocks = content as Array<Record<string, unknown>>;
        const textBlocks = blocks
          .filter((b) => b.type === 'text')
          .map((b) => String(b.text ?? ''));
        if (textBlocks.length) {
          events.push({
            type: 'user-input',
            label: `用户输入 (第${turnIndex}轮)`,
            content: textBlocks.join('\n'),
            turnIndex,
          });
        }

        for (const block of blocks) {
          if (block.type === 'tool_result') {
            const toolUseId = String(block.tool_use_id ?? '');
            events.push({
              type: 'tool-result',
              label: `工具结果 (${toolUseId.slice(0, 8)}...)`,
              content: stringifyContent(block.content),
              turnIndex,
            });
          }
        }
      }
      continue;
    }

    if (role === 'assistant') {
      const content = msg.content;
      if (!Array.isArray(content)) continue;

      for (const block of content as Array<Record<string, unknown>>) {
        const blockType = block.type as string;

        if (blockType === 'text') {
          const text = String(block.text ?? '');
          if (text) {
            events.push({
              type: 'llm-response',
              label: `LLM 响应 (第${turnIndex}轮)`,
              content: text,
              turnIndex,
            });
          }
        } else if (blockType === 'tool_use') {
          const name = String(block.name ?? '(unknown)');
          const input = block.input;
          events.push({
            type: 'tool-call',
            label: '工具调用',
            content: name,
            toolName: name,
            toolArgs: typeof input === 'string' ? input : JSON.stringify(input),
            turnIndex,
          });
        } else if (blockType === 'thinking') {
          const thinking = String(block.thinking ?? '');
          if (thinking) {
            events.push({
              type: 'llm-response',
              label: `LLM 思考 (第${turnIndex}轮)`,
              content: thinking,
              turnIndex,
            });
          }
        }
      }
    }
  }

  // 解析响应体
  const respEvents = parseAnthropicResponse(responseBody, path, turnIndex);
  events.push(...respEvents);

  return events;
}

function parseAnthropicResponse(
  responseBody: string,
  _path: string,
  turnIndex: number,
): TimelineEvent[] {
  const events: TimelineEvent[] = [];

  try {
    const parsed = safeJsonParse(responseBody);
    if (parsed) {
      extractAnthropicContent(parsed, events, turnIndex);
      return events;
    }

    const reconstructed = reconstructAnthropicStream(responseBody);
    if (reconstructed) {
      extractAnthropicContent(reconstructed, events, turnIndex);
    }
  } catch {
    // ignore
  }

  return events;
}

function extractAnthropicContent(
  parsed: Record<string, unknown>,
  events: TimelineEvent[],
  turnIndex: number,
): void {
  const content = parsed.content as Array<Record<string, unknown>> | undefined;
  if (!content?.length) return;

  for (const block of content) {
    const blockType = block.type as string;

    if (blockType === 'text') {
      const text = String(block.text ?? '');
      if (text) {
        events.push({
          type: 'llm-response',
          label: `LLM 响应 (第${turnIndex}轮)`,
          content: text,
          turnIndex,
        });
      }
    } else if (blockType === 'tool_use') {
      const name = String(block.name ?? '(unknown)');
      const input = block.input;
      events.push({
        type: 'tool-call',
        label: '工具调用',
        content: name,
        toolName: name,
        toolArgs: typeof input === 'string' ? input : JSON.stringify(input),
        turnIndex,
      });
    } else if (blockType === 'thinking') {
      const thinking = String(block.thinking ?? '');
      if (thinking) {
        events.push({
          type: 'llm-response',
          label: `LLM 思考 (第${turnIndex}轮)`,
          content: thinking,
          turnIndex,
        });
      }
    }
  }
}

// ============================================================
// SSE 流式响应还原（轻量版）
// ============================================================

interface SSEEvent {
  data: string;
}

function parseSSE(body: string): SSEEvent[] {
  if (!body) return [];
  const normalized = body.replace(/\r\n/g, '\n');
  const blocks = normalized.split(/\n\n/);
  const events: SSEEvent[] = [];

  for (const block of blocks) {
    if (!block.trim()) continue;
    const lines = block.split('\n');
    for (const line of lines) {
      if (line.startsWith('data: ')) {
        const value = line.slice(6);
        if (value === '[DONE]') continue;
        events.push({ data: value });
      }
    }
  }

  return events;
}

function reconstructOpenAIStream(body: string): Record<string, unknown> | null {
  const events = parseSSE(body);
  if (events.length === 0) return null;

  let id = '';
  let model = '';
  interface ChoiceState { contentParts: string[]; toolCallMap: Map<number, { id: string; name: string; args: string }>; finishReason: string | null; }
  const choiceMap = new Map<number, ChoiceState>();

  const getChoice = (idx: number): ChoiceState => {
    if (!choiceMap.has(idx)) {
      choiceMap.set(idx, { contentParts: [], toolCallMap: new Map(), finishReason: null });
    }
    return choiceMap.get(idx)!;
  };

  for (const ev of events) {
    let data: Record<string, unknown>;
    try {
      data = JSON.parse(ev.data);
    } catch {
      continue;
    }

    if (data.id && !id) id = String(data.id);
    if (data.model && !model) model = String(data.model);

    const choices = data.choices as Array<Record<string, unknown>> | undefined;
    if (!choices) continue;

    for (const choice of choices) {
      const choiceIdx = (choice.index as number) ?? 0;
      const state = getChoice(choiceIdx);

      if (choice.finish_reason != null) {
        state.finishReason = String(choice.finish_reason);
      }

      const delta = choice.delta as Record<string, unknown> | undefined;
      if (!delta) continue;

      if (delta.content != null) {
        state.contentParts.push(String(delta.content));
      }

      const deltaToolCalls = delta.tool_calls as Array<Record<string, unknown>> | undefined;
      if (deltaToolCalls) {
        for (const tc of deltaToolCalls) {
          const tcIdx = tc.index as number;
          if (!state.toolCallMap.has(tcIdx)) {
            state.toolCallMap.set(tcIdx, { id: '', name: '', args: '' });
          }
          const entry = state.toolCallMap.get(tcIdx)!;
          if (tc.id) entry.id = String(tc.id);
          const fn = tc.function as Record<string, unknown> | undefined;
          if (fn) {
            if (fn.name) entry.name += String(fn.name);
            if (fn.arguments) entry.args += String(fn.arguments);
          }
        }
      }
    }
  }

  const choices = Array.from(choiceMap.entries()).map(([idx, state]) => {
    const message: Record<string, unknown> = { role: 'assistant', content: state.contentParts.join('') };
    if (state.toolCallMap.size > 0) {
      message.tool_calls = Array.from(state.toolCallMap.values()).map((tc) => ({
        id: tc.id,
        type: 'function',
        function: { name: tc.name, arguments: tc.args },
      }));
    }
    return { index: idx, message, finish_reason: state.finishReason };
  });

  if (choices.length === 0) {
    choices.push({ index: 0, message: { role: 'assistant', content: '' }, finish_reason: null });
  }

  return { id, object: 'chat.completion', model, choices };
}

function reconstructAnthropicStream(body: string): Record<string, unknown> | null {
  const events = parseSSE(body);
  if (events.length === 0) return null;

  let messageId = '';
  let model = '';
  let stopReason: string | null = null;
  const blocks: Array<Record<string, unknown>> = [];

  for (const ev of events) {
    let data: Record<string, unknown>;
    try {
      data = JSON.parse(ev.data);
    } catch {
      continue;
    }

    const eventType = data.type as string;

    switch (eventType) {
      case 'message_start': {
        const msg = data.message as Record<string, unknown> | undefined;
        if (msg) {
          messageId = String(msg.id ?? '');
          model = String(msg.model ?? '');
        }
        break;
      }
      case 'content_block_start': {
        const idx = data.index as number;
        const cb = data.content_block as Record<string, unknown> | undefined;
        if (!cb) break;
        while (blocks.length <= idx) blocks.push({});
        blocks[idx] = { ...cb };
        break;
      }
      case 'content_block_delta': {
        const idx = data.index as number;
        const delta = data.delta as Record<string, unknown> | undefined;
        if (!delta || !blocks[idx]) break;

        if (delta.type === 'text_delta') {
          blocks[idx].text = String(blocks[idx].text ?? '') + String(delta.text ?? '');
        } else if (delta.type === 'input_json_delta') {
          const current = typeof blocks[idx].input === 'string' ? blocks[idx].input : '';
          blocks[idx].input = (current as string) + String(delta.partial_json ?? '');
        } else if (delta.type === 'thinking_delta') {
          blocks[idx].thinking = String(blocks[idx].thinking ?? '') + String(delta.thinking ?? '');
        } else if (delta.type === 'signature_delta') {
          blocks[idx].signature = String(blocks[idx].signature ?? '') + String(delta.signature ?? '');
        }
        break;
      }
      case 'message_delta': {
        const delta = data.delta as Record<string, unknown> | undefined;
        if (delta?.stop_reason != null) stopReason = String(delta.stop_reason);
        break;
      }
    }
  }

  // 后处理：tool_use 的 input 从字符串 parse 为对象
  for (const block of blocks) {
    if (block.type === 'tool_use' && typeof block.input === 'string') {
      try {
        block.input = JSON.parse(block.input as string);
      } catch {
        // 保留原始字符串
      }
    }
  }

  const content = blocks.filter((b) => Object.keys(b).length > 1);
  const result: Record<string, unknown> = {
    id: messageId,
    type: 'message',
    role: 'assistant',
    content,
    model,
    stop_reason: stopReason,
  };

  return result;
}

// ============================================================
// 辅助函数
// ============================================================

function stringifyContent(content: unknown): string {
  if (typeof content === 'string') return content;
  if (content === null || content === undefined) return '';
  if (Array.isArray(content)) {
    const parts: string[] = [];
    for (const item of content as Array<{ type: string; text?: string; image_url?: unknown }>) {
      if (typeof item !== 'object' || item === null) continue;
      if (item.type === 'text') {
        parts.push(item.text ?? '');
      } else if (item.type === 'image_url') {
        parts.push('[图片]');
      } else {
        parts.push(`[${item.type || '未知类型'}]`);
      }
    }
    return parts.join('\n');
  }
  return JSON.stringify(content);
}

function safeJsonParse(raw: string): Record<string, unknown> | null {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw);
    if (typeof parsed === 'object' && parsed !== null && !Array.isArray(parsed)) {
      return parsed as Record<string, unknown>;
    }
    return null;
  } catch {
    return null;
  }
}

// ============================================================
// Mermaid 序列图 DSL 生成
// ============================================================

function sanitizeDSL(text: string): string {
  const HASH_PLACEHOLDER = '\x00HASH\x00';
  return text
    .replace(/\r?\n/g, ' ')
    .replace(/"/g, '')
    .replace(/[{}=]/g, ' ')
    .replace(/;/g, '；')
    .replace(/#/g, HASH_PLACEHOLDER)
    .replace(/</g, '#lt;')
    .replace(/>/g, '#gt;')
    .replace(new RegExp(HASH_PLACEHOLDER.replace(/\x00/g, '\\x00'), 'g'), '#35;');
}

function truncateDSL(text: string, maxLen: number): string {
  if (text.length <= maxLen) return text;
  return text.slice(0, maxLen) + '...';
}

function fmtDSL(text: string, maxLen: number): string {
  return truncateDSL(sanitizeDSL(text), maxLen);
}

export function generateSequenceDSL(events: TimelineEvent[]): string {
  if (events.length === 0) return '';

  const lines: string[] = ['sequenceDiagram'];

  lines.push('    participant 用户');
  lines.push('    participant AI应用');
  lines.push('    participant LLM');
  lines.push('    participant 工具');

  const grouped = new Map<number, TimelineEvent[]>();
  for (const e of events) {
    const t = e.turnIndex;
    if (!grouped.has(t)) grouped.set(t, []);
    grouped.get(t)!.push(e);
  }

  const turns = Array.from(grouped.entries()).sort((a, b) => a[0] - b[0]);

  for (const [turnIdx, turnEvents] of turns) {
    const isSystemTurn = turnIdx === 0 && turnEvents.every((e) => e.type === 'system');

    if (turnIdx > 0) {
      lines.push(`    Note over 用户,工具: ═══ 第${turnIdx}轮 ═══`);
    }

    for (const event of turnEvents) {
      switch (event.type) {
        case 'system': {
          if (isSystemTurn) {
            lines.push(`    Note over AI应用,LLM: 【System】${fmtDSL(event.content, 60)}`);
          }
          break;
        }
        case 'user-input': {
          const content = fmtDSL(event.content, 80);
          lines.push(`    用户->>AI应用: ${content}`);
          lines.push(`    AI应用->>LLM: ${content}`);
          break;
        }
        case 'llm-response': {
          const content = fmtDSL(event.content, 80);
          lines.push(`    LLM-->>AI应用: ${content}`);
          lines.push(`    AI应用-->>用户: ${content}`);
          break;
        }
        case 'tool-call': {
          const name = sanitizeDSL(event.toolName || event.content);
          const args = event.toolArgs ? fmtDSL(event.toolArgs, 60) : '';
          const label = args ? `${name}(${args})` : name;
          lines.push(`    LLM->>工具: ${label}`);
          break;
        }
        case 'tool-result': {
          lines.push(`    工具-->>LLM: ${fmtDSL(event.content, 80)}`);
          break;
        }
      }
    }
  }

  return lines.join('\n');
}
