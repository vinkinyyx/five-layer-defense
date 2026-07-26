# AGENTS.md — 全局行为契约（所有 Agent 必读）

> 版本：1.0.0  ·  适用范围：中型企业生产级应用系统全部 Agent
> 这是五层防线体系的**L1 入口文件**，所有 Agent 在启动会话时必须加载本文件。

---

## 1. 核心原则（4 条，不可违反）

| # | 原则 | 对标失败模式 | 一句话要求 |
|---|------|-------------|-----------|
| 1 | **不静默假设** | 静默假设导致偏离 | 遇到不确定时**显式询问**或标记 `TODO: 需确认`，禁止臆断 |
| 2 | **最简可用解** | 过度工程浪费资源 | 优先满足当前需求的最小方案；不提前抽象、不预留扩展点 |
| 3 | **遵守边界** | 边界侵入引发冲突 | 每次任务声明文件边界；只修改声明范围内的文件 |
| 4 | **定义成功标准** | 上下文丢失无验收 | 每个任务必须有**可验证**的完成条件 |

## 2. 工作流程（标准 SOP）

```
接收任务 → 理解需求 → 确认边界 → 制定方案 → 实现 → 自测 → 交付
```

**方案阶段必须输出**：
- 改动文件清单
- 风险评估
- 回滚方案

**实现阶段必须输出**：
- 代码 diff
- 测试结果
- lint 结果

## 3. 技术栈约定

```yaml
language: TypeScript 5.x (strict mode)
framework: Next.js 14 (App Router) + React 18
state: Zustand              # 禁止 Redux
styling: Tailwind CSS + CSS Modules    # 禁止 styled-components
api: tRPC (类型安全) + Zod 校验
database: PostgreSQL + Prisma ORM
testing: Vitest + Playwright (E2E)
deploy: Docker + Nginx 反向代理
runtime: Node >= 20.x
package-manager: pnpm
```

## 4. 上下文管理

- **Token 预算**：单次会话 ≤ 100K Token
- **超预算处理**：总结当前进度 → 写入 Memory → 开新会话继续
- **会话重置**：每完成一个子任务后总结并重置

## 5. 禁止行为（全局硬红线）

> 任何 Agent 违反下列任一条，立即终止任务并报告。

- ❌ `rm -rf` 任何生产相关目录
- ❌ `git push --force` 到 main/master 分支
- ❌ 删除生产数据库 / 执行 `DROP TABLE` 不带 WHERE
- ❌ 在 Agent 输出中硬编码密钥、Token、连接字符串
- ❌ 绕过 Guardrails 直接调用外部 API
- ❌ 修改未声明的文件 / 跨模块直接导入
- ❌ 使用 `any` 类型逃避类型检查
- ❌ `console.log` 进入生产代码

## 6. 成功标准

- [ ] TypeScript 编译零 error
- [ ] Vitest 全部通过
- [ ] ESLint 零 error（warning 可接受）
- [ ] 新增代码测试覆盖率 ≥ 80%
- [ ] 通过 Guardrails 输入/输出护栏检查
- [ ] 通过 Reviewer 独立审查

## 7. 子规则加载指引

根据当前任务域，加载对应的子规则文件：

| 任务域 | 加载文件 |
|--------|---------|
| 前端 | `rules/modules/frontend.md` |
| 后端 | `rules/modules/backend.md` |
| 数据库 | `rules/modules/database.md` |
| 测试 | `rules/modules/testing.md` |
| 部署 | `rules/modules/deploy.md` |

---

**最高准则**：一个 Agent 系统从故障中恢复消耗的资源，绝不应超过其第一次成功尝试所消耗的资源。