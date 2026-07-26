/**
 * orchestrator/index.ts
 * 统一编排入口
 */
import { runActorCriticFlow } from './actor-critic-flow';
import { loadAgent } from './agent-loader';
import { Guardrails } from '../guardrails/guardrails';

export interface TaskRequest {
  task: string;
  mode?: 'actor-critic' | 'single-agent';
  context?: Record<string, unknown>;
  rules_scope?: string;
}

export async function executeTask(request: TaskRequest) {
  const guardrails = new Guardrails();

  // 检查熔断器
  const circuitCheck = guardrails.checkCircuitBreaker();
  if (!circuitCheck.passed) {
    throw new Error(`熔断器拦截: ${circuitCheck.reason}`);
  }

  // 加载 Agent
  const agents = {
    explorer: loadAgent('explorer'),
    planner: loadAgent('planner'),
    implementer: loadAgent('implementer'),
    reviewer: loadAgent('reviewer'),
    verifier: loadAgent('verifier'),
  };

  // 路由到对应模式
  switch (request.mode || 'actor-critic') {
    case 'actor-critic':
      return runActorCriticFlow(request, agents);
    case 'single-agent':
      // 单 Agent 模式：直接执行
      return agents.implementer.execute(request);
    default:
      throw new Error(`Unknown mode: ${request.mode}`);
  }
}