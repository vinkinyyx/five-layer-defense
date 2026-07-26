# 五层防线架构总览

## 架构图

```
┌─────────────────────────────────────────────────────────┐
│  L5 · Guardrails 兜底安全                                │
│  ├── 输入护栏 (注入/越权/敏感数据/Token 预算)            │
│  ├── 输出护栏 (安全/边界/依赖/规范/测试覆盖)             │
│  ├── 硬约束 (步数/Token/费用/超时/熔断)                  │
│  └── Eval 闭环 (Trace→Eval→Bad Case→更新→回归)         │
├─────────────────────────────────────────────────────────┤
│  L4 · 多 Agent 分工隔离                                  │
│  ├── Explorer (只读探索) → Planner (方案设计)            │
│  ├── Implementer (编码实现)                              │
│  ├── Reviewer (独立审查) ← 与 Implementer 独立上下文     │
│  ├── Verifier (验收测试)                                 │
│  └── 编排模式: Actor-Critic / MetaGPT SOP                │
├─────────────────────────────────────────────────────────┤
│  L3 · Skill 封装能力                                     │
│  ├── ① skill.yaml 预加载 (~200 Token)                    │
│  ├── ② SKILL.md 按需加载 (~2K Token)                     │
│  ├── ③ references 按需引用 (按实际)                      │
│  └── 4 个示例 Skill: deploy / db-migration / code-review │
│                      / incident-response                 │
├─────────────────────────────────────────────────────────┤
│  L2 · Memory 沉淀经验                                    │
│  ├── Working (工作记忆)  → 会话结束蒸馏                   │
│  ├── Episodic (情景记忆) → 混合检索 (BM25+向量+RRF)      │
│  ├── Semantic (语义记忆) → 人工审核写入                   │
│  └── Procedural (程序性) → Skill 性能追踪                 │
├─────────────────────────────────────────────────────────┤
│  L1 · Rule 管住行为                                      │
│  ├── AGENTS.md (全局契约)                                │
│  ├── rules/modules/*.md (分域规则)                       │
│  └── rules/ci/check-rules.ps1 (CI 拦截脚本)              │
└─────────────────────────────────────────────────────────┘
```

## 数据流

```
User Request
     │
     ▼
┌─────────────┐
│  输入护栏    │ ← L5
└──────┬──────┘
       │
       ▼
┌─────────────┐
│  Orchestrator│
│  (Actor-Critic)
└──────┬──────┘
       │
   ┌───┴───┐
   ▼       ▼
Explorer  Planner
   │       │
   └───┬───┘
       ▼
   Implementer
       │
       ▼
   输出护栏 ← L5
       │
       ▼
   Reviewer (独立上下文)
       │
       ▼
   Verifier
       │
       ▼
   审计日志 → Eval 闭环 ← L5
```

## 模块清单

| 模块 | 路径 | 职责 |
|------|------|------|
| AGENTS.md | `/AGENTS.md` | 全局行为契约 |
| 分域规则 | `/rules/modules/*.md` | 前端/后端/数据库/测试/部署规则 |
| CI 拦截 | `/rules/ci/check-rules.ps1` | 扫描 diff 中禁止模式 |
| Memory Schema | `/memory/schema.prisma` | 四层记忆 Prisma 模型 |
| Memory Client | `/memory/memory-client.ts` | 统一记忆读写 + 混合检索 |
| 脱敏工具 | `/memory/redact.ts` | PII/密钥/URL 脱敏 |
| 混合检索 SQL | `/memory/migrations/001_hybrid_search.sql` | BM25+向量+RRF |
| Skill YAML | `/skills/<name>/skill.yaml` | 预加载元数据 |
| Skill Doc | `/skills/<name>/SKILL.md` | 完整使用说明 |
| Skill Refs | `/skills/<name>/references/` | 附加资源 |
| Agent Config | `/agents/<role>/agent.yaml` | 角色定义 + 权限 + Prompt |
| Actor-Critic | `/orchestrator/actor-critic-flow.ts` | 五角色编排核心 |
| Orchestrator | `/orchestrator/index.ts` | 统一入口 |
| Agent Loader | `/orchestrator/agent-loader.ts` | YAML → Agent 实例 |
| Guardrails | `/guardrails/guardrails.ts` | 输入/输出/约束/熔断 |
| Eval 配置 | `/guardrails/eval/eval-pipeline.yaml` | 评估维度 + 阈值 + 闭环 |

## 关键决策

| 决策 | 选择 | 理由 |
|------|------|------|
| 记忆数据库 | PostgreSQL + pgvector | 语义检索需要向量；已有运维经验 |
| 混合检索 | BM25 + 向量 + RRF | R@5 达 95.2%，CoALA 论文基准 |
| 编排模式 | Actor-Critic 优先 | 独立审查 = Loop 可靠性关键 |
| 护栏实现 | TypeScript 正则 + CI 脚本 | 简单有效，无需复杂 NLP |
| 技能治理 | Semantic Versioning + CI 审核 | 与代码治理一致，降低认知负担 |

## 风险与建议

| 风险 | 影响 | 应对 |
|------|------|------|
| 多 Agent Token 消耗高 | 成本翻倍 | 引入步数/Token 硬约束；优先单 Agent |
| 向量检索性能瓶颈 | 查询慢 | pgvector ivfflat 索引；> 百万级时迁移到 Milvus |
| 规则维护成本高 | 规则过时 | 每季度回顾；Eval 驱动更新 |
| Agent 权限绕过 | 安全隐患 | 权限白名单 + CI 脚本扫描 + 审计日志 |