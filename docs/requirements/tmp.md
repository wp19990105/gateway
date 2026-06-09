# dsl语法
sequenceDiagram
    participant 用户
    participant AI应用
    participant LLM
    participant 工具
    Note over AI应用,LLM: 【System】x-anthropic-billing-header: cc_version 2.1.133.43c; cc_entry...
    Note over 用户,工具: ═══ 第1轮 ═══
    用户->>AI应用: #lt;system-reminder#gt; The following skills are available for use with the Skil...
    AI应用->>LLM: #lt;system-reminder#gt; The following skills are available for use with the Skil...
    LLM-->>AI应用: The user just said hi - a simple greeting. I should respond briefly in Chinese s...
    AI应用-->>用户: The user just said hi - a simple greeting. I should respond briefly in Chinese s...
    LLM-->>AI应用: 你好！有什么可以帮你的吗？
    AI应用-->>用户: 你好！有什么可以帮你的吗？

# 前端报错
序列图渲染失败：Parse error on line 6: ...133.43c; cc_entry... Note over 用户,工具 -----------------------^ Expecting '()', 'SOLID_OPEN_ARROW', 'DOTTED_OPEN_ARROW', 'SOLID_ARROW', 'SOLID_ARROW_TOP', 'SOLID_ARROW_BOTTOM', 'STICK_ARROW_TOP', 'STICK_ARROW_BOTTOM', 'SOLID_ARROW_TOP_DOTTED', 'SOLID_ARROW_BOTTOM_DOTTED', 'STICK_ARROW_TOP_DOTTED', 'STICK_ARROW_BOTTOM_DOTTED', 'SOLID_ARROW_TOP_REVERSE', 'SOLID_ARROW_BOTTOM_REVERSE', 'STICK_ARROW_TOP_REVERSE', 'STICK_ARROW_BOTTOM_REVERSE', 'SOLID_ARROW_TOP_REVERSE_DOTTED', 'SOLID_ARROW_BOTTOM_REVERSE_DOTTED', 'STICK_ARROW_TOP_REVERSE_DOTTED', 'STICK_ARROW_BOTTOM_REVERSE_DOTTED', 'BIDIRECTIONAL_SOLID_ARROW', 'DOTTED_ARROW', 'BIDIRECTIONAL_DOTTED_ARROW', 'SOLID_CROSS', 'DOTTED_CROSS', 'SOLID_POINT', 'DOTTED_POINT', got 'NEWLINE'
请切换到"代码"视图查看原始 DSL