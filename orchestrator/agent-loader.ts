/**
 * orchestrator/agent-loader.ts
 * Agent 加载器：从 agent.yaml 加载配置，创建 Agent 实例
 */

import { readFileSync } from 'fs';
import { resolve } from 'path';
import YAML from 'yaml';

export interface Agent {
  id: string;
  role: string;
  permissions: string[];
  forbidden: string[];
  systemPrompt: string;
  contextBudget: { max_tokens: number; max_files: number };
  execute(input: unknown): Promise<{ output: any; tokens: number }>;
}

export function loadAgent(agentId: string): Agent {
  const configPath = resolve(__dirname, `../agents/${agentId}/agent.yaml`);
  const raw = readFileSync(configPath, 'utf-8');
  const config = YAML.parse(raw);

  return {
    id: agentId,
    role: config.role,
    permissions: config.permissions || [],
    forbidden: config.forbidden || [],
    systemPrompt: config.system_prompt,
    contextBudget: config.context_budget,
    execute: async (input: unknown) => {
      // 这里接入实际的 LLM API（OpenAI / Anthropic / 本地模型）
      // 使用 systemPrompt + input 构造 prompt，调用模型
      // 返回 { output, tokens }
      throw new Error('Agent.execute 需接入实际 LLM 后端');
    },
  };
}