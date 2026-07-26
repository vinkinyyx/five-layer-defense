/**
 * orchestrator/actor-critic-flow.ts
 * Actor-Critic 编排模式核心实现
 *
 * 设计哲学：
 * 1. Actor 执行 → Critic 独立审查 → 反馈迭代 → 直到通过
 * 2. 每个 Actor 使用独立上下文，错误隔离
 * 3. 最大迭代 3 轮，防止死循环
 * 4. Verifier 做最终验收
 */

import { Agent } from './agent-loader';
import { Guardrails } from '../guardrails/guardrails';
import { memory } from '../memory/memory-client';

interface TaskInput {
  task: string;
  context?: Record<string, unknown>;
  max_iterations?: number;
}

interface FlowResult {
  success: boolean;
  iterations: number;
  final_output: string;
  review_feedback?: string;
  verifier_result?: VerifierResult;
  total_tokens: number;
  duration_ms: number;
}

interface VerifierResult {
  overall: 'passed' | 'failed';
  checks: Array<{ name: string; status: string }>;
}

/**
 * Actor-Critic 主流程
 */
export async function runActorCriticFlow(
  input: TaskInput,
  agents: {
    explorer: Agent;
    planner: Agent;
    implementer: Agent;
    reviewer: Agent;
    verifier: Agent;
  }
): Promise<FlowResult> {
  const start = Date.now();
  const guardrails = new Guardrails();
  let iterations = 0;
  const max_iterations = input.max_iterations ?? 3;
  let total_tokens = 0;
  let final_output = '';
  let review_feedback: string | undefined;

  // ───── Step 0: 输入护栏 ─────
  const input_check = await guardrails.checkInput({
    task: input.task,
    agent_id: 'orchestrator',
  });
  if (!input_check.passed) {
    return {
      success: false,
      iterations: 0,
      final_output: `输入护栏拦截: ${input_check.reason}`,
      total_tokens: 0,
      duration_ms: Date.now() - start,
    };
  }

  try {
    // ───── Step 1: Explorer 探索 ─────
    const explorer_result = await agents.explorer.execute({
      task: input.task,
      rules: loadRules('global'),
    });
    total_tokens += explorer_result.tokens;
    await memory.writeWorking(sessionId(), 'explorer', explorer_result, explorer_result.tokens);

    // ───── Step 2: Planner 规划 ─────
    const planner_result = await agents.planner.execute({
      task: input.task,
      context: explorer_result.output,
      rules: loadRules('global'),
    });
    total_tokens += planner_result.tokens;
    await memory.writeWorking(sessionId(), 'planner', planner_result, planner_result.tokens);

    // ───── Step 3-5: Actor-Critic 迭代 ─────
    let current_impl = '';
    while (iterations < max_iterations) {
      iterations++;

      // Actor: Implementer 执行
      const impl_result = await agents.implementer.execute({
        task: input.task,
        plan: planner_result.output,
        feedback: review_feedback,
        rules: loadRules('backend'), // 动态加载对应模块规则
      });
      total_tokens += impl_result.tokens;
      await memory.writeWorking(sessionId(), 'implementer', impl_result, impl_result.tokens);

      // 输出护栏
      const output_check = await guardrails.checkOutput({
        diff: impl_result.output,
        agent_id: 'implementer',
      });
      if (!output_check.passed) {
        review_feedback = output_check.reason;
        continue; // 触发下一轮迭代
      }

      // Critic: Reviewer 独立审查
      const review_result = await agents.reviewer.execute({
        diff: impl_result.output,
        plan: planner_result.output,
        // ⚠️ 关键：Reviewer 不接收 Implementer 的上下文
        // 只接收 diff + plan，独立判断
      });
      total_tokens += review_result.tokens;
      await memory.writeWorking(sessionId(), 'reviewer', review_result, review_result.tokens);

      if (review_result.output.verdict === 'approve') {
        current_impl = impl_result.output;
        break;
      }

      review_feedback = review_result.output.comments?.join('\n') || '需要修改';
    }

    if (iterations >= max_iterations) {
      return {
        success: false,
        iterations,
        final_output: current_impl || '迭代超时，未达到通过条件',
        review_feedback,
        total_tokens,
        duration_ms: Date.now() - start,
      };
    }

    // ───── Step 6: Verifier 验收 ─────
    const verify_result = await agents.verifier.execute({
      diff: current_impl,
      rules: loadRules('testing'),
    });
    total_tokens += verify_result.tokens;
    await memory.writeWorking(sessionId(), 'verifier', verify_result, verify_result.tokens);

    final_output = current_impl;

    // ───── Step 7: 会话蒸馏 ─────
    await memory.distillSession(sessionId(), {
      task: input.task,
      actions: ['explore', 'plan', `implement x${iterations}`, 'review', 'verify'],
      outcome: verify_result.output.overall === 'passed' ? 'SUCCESS' : 'PARTIAL',
      key_learning: review_feedback || '一次通过',
      tags: ['actor-critic', input.task.slice(0, 20)],
    });

    return {
      success: verify_result.output.overall === 'passed',
      iterations,
      final_output,
      review_feedback,
      verifier_result: verify_result.output,
      total_tokens,
      duration_ms: Date.now() - start,
    };

  } catch (error: any) {
    // 失败隔离：记录到 Bad Case
    await memory.distillSession(sessionId(), {
      task: input.task,
      actions: ['error'],
      outcome: 'FAILURE',
      key_learning: error.message,
      tags: ['error', 'actor-critic'],
    });

    return {
      success: false,
      iterations,
      final_output: `执行失败: ${error.message}`,
      total_tokens,
      duration_ms: Date.now() - start,
    };
  }
}

// ───── 辅助函数 ─────
function loadRules(scope: string) {
  // 加载对应 scope 的 rule 文件
  const fs = require('fs');
  const path = require('path');
  const rulePath = path.resolve(__dirname, `../rules/${scope}.md`);
  if (fs.existsSync(rulePath)) {
    return fs.readFileSync(rulePath, 'utf-8');
  }
  return '';
}

function sessionId(): string {
  return process.env.SESSION_ID || `sess-${Date.now()}`;
}