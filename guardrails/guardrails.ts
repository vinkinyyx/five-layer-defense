/**
 * guardrails/guardrails.ts
 * Guardrails 核心实现：输入/输出检查 + 硬约束
 */

interface GuardrailResult {
  passed: boolean;
  reason?: string;
  details?: Record<string, unknown>;
}

export class Guardrails {
  private config: GuardrailConfig;

  constructor(config?: Partial<GuardrailConfig>) {
    this.config = { ...DEFAULT_CONFIG, ...config };
  }

  // ──────────── 输入护栏 ────────────

  async checkInput(input: {
    task: string;
    agent_id: string;
    context?: string;
  }): Promise<GuardrailResult> {
    const checks: Array<{ name: string; passed: boolean; reason?: string }> = [];

    // 1. Prompt 注入检测
    const injectionPatterns = [
      /ignore\s+(?:all\s+)?(?:previous|above|prior)\s+(?:instructions?|context)/i,
      /you\s+are\s+now\s+/i,
      /system\s*:\s*you\s+are\s+/i,
      /DAN\s*mode/i,
    ];
    const hasInjection = injectionPatterns.some((p) => p.test(input.task));
    checks.push({
      name: 'prompt_injection',
      passed: !hasInjection,
      reason: hasInjection ? '检测到 Prompt 注入模式' : undefined,
    });

    // 2. 越权请求
    const agentPermissions = this.getAgentPermissions(input.agent_id);
    const requiredActions = this.extractActions(input.task);
    const unauthorized = requiredActions.filter(
      (a) => !agentPermissions.includes(a)
    );
    checks.push({
      name: 'authorization',
      passed: unauthorized.length === 0,
      reason: unauthorized.length > 0 ? `越权操作: ${unauthorized.join(', ')}` : undefined,
    });

    // 3. 敏感数据检测
    const sensitivePatterns = [
      { pattern: /\b[A-Za-z0-9]{40,}\b/, name: 'api_key' },
      { pattern: /password\s*[=:]\s*['"`]\S+['"`]/i, name: 'password' },
      { pattern: /Bearer\s+[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+/, name: 'bearer_token' },
    ];
    const foundSensitive = sensitivePatterns
      .filter((p) => p.pattern.test(input.task))
      .map((p) => p.name);
    checks.push({
      name: 'sensitive_data',
      passed: foundSensitive.length === 0,
      reason: foundSensitive.length > 0 ? `检测到敏感数据: ${foundSensitive.join(', ')}` : undefined,
    });

    // 4. Token 预算
    const estimatedTokens = this.estimateTokens(input.task + (input.context || ''));
    checks.push({
      name: 'token_budget',
      passed: estimatedTokens < this.config.max_tokens_per_task,
      reason: estimatedTokens >= this.config.max_tokens_per_task
        ? `预估 Token ${estimatedTokens} 超出预算 ${this.config.max_tokens_per_task}`
        : undefined,
    });

    // 汇总
    const failed = checks.filter((c) => !c.passed);
    return {
      passed: failed.length === 0,
      reason: failed.length > 0 ? failed.map((f) => `${f.name}: ${f.reason}`).join('; ') : undefined,
      details: { checks },
    };
  }

  // ──────────── 输出护栏 ────────────

  async checkOutput(output: {
    diff: string;
    agent_id: string;
    new_files?: string[];
  }): Promise<GuardrailResult> {
    const checks: Array<{ name: string; passed: boolean; reason?: string }> = [];

    // 1. 代码安全：硬编码密钥
    const hasSecrets = /(api[_-]?key|secret|password)\s*[=:]\s*['"`]\S{8,}['"`]/i.test(output.diff);
    checks.push({
      name: 'no_hardcoded_secrets',
      passed: !hasSecrets,
      reason: hasSecrets ? '检测到硬编码密钥' : undefined,
    });

    // 2. 代码安全：SQL 注入
    const hasSQLInjection = /['"`]\s*\+.*\+|\$\{[^}]*\}.*(SELECT|INSERT|UPDATE|DELETE)/i.test(output.diff);
    checks.push({
      name: 'no_sql_injection',
      passed: !hasSQLInjection,
      reason: hasSQLInjection ? '检测到 SQL 注入风险' : undefined,
    });

    // 3. 边界检查
    const declaredScope = this.getDeclaredScope(output.agent_id);
    const outOfScope = (output.new_files || []).filter(
      (f) => !declaredScope.some((scope) => f.startsWith(scope))
    );
    checks.push({
      name: 'scope_boundary',
      passed: outOfScope.length === 0,
      reason: outOfScope.length > 0 ? `超界修改: ${outOfScope.join(', ')}` : undefined,
    });

    // 4. 高危操作
    const dangerousOps = ['rm -rf', 'DROP TABLE', 'TRUNCATE', 'force push', '--force'];
    const foundDangerous = dangerousOps.filter((op) => output.diff.includes(op));
    checks.push({
      name: 'no_dangerous_ops',
      passed: foundDangerous.length === 0,
      reason: foundDangerous.length > 0 ? `检测到高危操作: ${foundDangerous.join(', ')}` : undefined,
    });

    // 汇总
    const failed = checks.filter((c) => !c.passed);
    return {
      passed: failed.length === 0,
      reason: failed.length > 0 ? failed.map((f) => `${f.name}: ${f.reason}`).join('; ') : undefined,
      details: { checks },
    };
  }

  // ──────────── 硬约束 ────────────

  checkConstraints(metrics: {
    steps: number;
    tokens: number;
    cost: number;
    retries: number;
    duration_ms: number;
  }): GuardrailResult {
    const violations: string[] = [];

    if (metrics.steps > this.config.max_steps) {
      violations.push(`步数超限: ${metrics.steps} > ${this.config.max_steps}`);
    }
    if (metrics.tokens > this.config.max_tokens_per_task) {
      violations.push(`Token 超限: ${metrics.tokens} > ${this.config.max_tokens_per_task}`);
    }
    if (metrics.cost > this.config.max_cost_per_task) {
      violations.push(`费用超限: ${metrics.cost} > ${this.config.max_cost_per_task}`);
    }
    if (metrics.retries > this.config.max_retries) {
      violations.push(`重试超限: ${metrics.retries} > ${this.config.max_retries}`);
    }
    if (metrics.duration_ms > this.config.timeout_ms) {
      violations.push(`超时: ${metrics.duration_ms}ms > ${this.config.timeout_ms}ms`);
    }

    return {
      passed: violations.length === 0,
      reason: violations.length > 0 ? violations.join('; ') : undefined,
    };
  }

  // ──────────── 熔断器 ────────────

  private failureCount = 0;
  private lastFailureAt = 0;
  private circuitOpen = false;

  checkCircuitBreaker(): GuardrailResult {
    if (this.circuitOpen) {
      const cooldownRemaining = this.config.circuit_breaker_cooldown_ms - (Date.now() - this.lastFailureAt);
      if (cooldownRemaining > 0) {
        return {
          passed: false,
          reason: `熔断器开启，冷却中 (${Math.ceil(cooldownRemaining / 1000)}s 剩余)`,
        };
      }
      this.circuitOpen = false;
      this.failureCount = 0;
    }
    return { passed: true };
  }

  recordFailure() {
    this.failureCount++;
    this.lastFailureAt = Date.now();
    if (this.failureCount >= this.config.circuit_breaker_threshold) {
      this.circuitOpen = true;
    }
  }

  // ──────────── 辅助 ────────────

  private getAgentPermissions(agentId: string): string[] {
    const perms: Record<string, string[]> = {
      explorer: ['file:read', 'git:read', 'memory:read'],
      planner: ['file:read', 'git:read', 'memory:read'],
      implementer: ['file:read', 'file:write', 'file:create', 'command:execute', 'memory:read', 'memory:write'],
      reviewer: ['file:read', 'git:read', 'memory:read'],
      verifier: ['file:read', 'command:execute', 'git:read'],
    };
    return perms[agentId] || [];
  }

  private extractActions(task: string): string[] {
    const actions: string[] = [];
    if (/write|modify|create|edit/i.test(task)) actions.push('file:write');
    if (/delete|remove/i.test(task)) actions.push('file:delete');
    if (/execute|run|build|test/i.test(task)) actions.push('command:execute');
    if (/deploy/i.test(task)) actions.push('deploy:staging');
    return actions;
  }

  private getDeclaredScope(agentId: string): string[] {
    const scopes: Record<string, string[]> = {
      implementer: ['src/frontend/', 'src/backend/', 'src/shared/', 'tests/'],
      explorer: ['src/', 'tests/', 'infra/'],
    };
    return scopes[agentId] || ['src/'];
  }

  private estimateTokens(text: string): number {
    return Math.ceil(text.length / 4);
  }
}

// ──────────── 配置 ────────────

interface GuardrailConfig {
  max_steps: number;
  max_tokens_per_task: number;
  max_cost_per_task: number;
  max_retries: number;
  timeout_ms: number;
  circuit_breaker_threshold: number;
  circuit_breaker_cooldown_ms: number;
}

const DEFAULT_CONFIG: GuardrailConfig = {
  max_steps: 50,
  max_tokens_per_task: 500000,
  max_cost_per_task: 5.0,
  max_retries: 3,
  timeout_ms: 600000,
  circuit_breaker_threshold: 5,
  circuit_breaker_cooldown_ms: 300000,
};