# 五层防线 —— 中型企业生产级 AI Agent 架构体系

## 快速开始

```bash
# 1. 安装依赖
pnpm install

# 2. 配置环境变量
cp .env.example .env
# 编辑 .env：DATABASE_URL, OPENAI_API_KEY

# 3. 初始化数据库
pnpm prisma migrate dev
pnpm prisma migrate deploy --schema=memory/schema.prisma
psql $DATABASE_URL -f memory/migrations/001_hybrid_search.sql

# 4. 启动 Orchestrator
pnpm dev
```

## 目录结构

```
five-layer-architecture/
├── AGENTS.md                     # L1: 全局行为契约
├── rules/
│   ├── modules/
│   │   ├── frontend.md           # 前端规则
│   │   ├── backend.md            # 后端规则
│   │   ├── database.md           # 数据库规则
│   │   ├── testing.md            # 测试规则
│   │   └── deploy.md             # 部署规则
│   └── ci/
│       └── check-rules.ps1       # CI 拦截脚本
├── memory/
│   ├── schema.prisma             # L2: 四层记忆 Schema
│   ├── memory-client.ts          # 统一记忆客户端
│   ├── embedding-provider.ts     # Embedding 提供方
│   ├── redact.ts                 # 脱敏工具
│   ├── migrations/
│   │   └── 001_hybrid_search.sql # 混合检索函数
│   └── governance.yaml           # 记忆治理策略
├── skills/
│   ├── deploy-to-staging/
│   │   ├── skill.yaml            # L3: 预加载层
│   │   ├── SKILL.md              # L3: 按需层
│   │   └── references/           # L3: 附加层
│   ├── db-migration/
│   ├── code-review/
│   ├── incident-response/
│   └── README.md                 # Skill 治理说明
├── agents/
│   ├── explorer/agent.yaml       # L4: 探索 Agent
│   ├── planner/agent.yaml        # L4: 方案 Agent
│   ├── implementer/agent.yaml    # L4: 实现 Agent
│   ├── reviewer/agent.yaml       # L4: 审查 Agent (独立上下文)
│   └── verifier/agent.yaml       # L4: 验证 Agent
├── orchestrator/
│   ├── index.ts                  # 统一编排入口
│   ├── actor-critic-flow.ts      # Actor-Critic 核心
│   └── agent-loader.ts           # Agent 加载器
├── guardrails/
│   ├── guardrails.ts             # L5: 护栏核心
│   └── eval/
│       └── eval-pipeline.yaml    # Eval 闭环配置
└── docs/
    └── architecture.md           # 架构文档
```

## 五层防线速查

| 层级 | 文件入口 | 解决的问题 |
|------|---------|-----------|
| L1 Rule | `AGENTS.md` | 行为规范不一致 |
| L2 Memory | `memory/memory-client.ts` | 经验无法沉淀复用 |
| L3 Skill | `skills/*/skill.yaml` | 能力无法复用、Token 浪费 |
| L4 Multi-Agent | `orchestrator/actor-critic-flow.ts` | 单 Agent 效率低、错误无隔离 |
| L5 Guardrails | `guardrails/guardrails.ts` | 失控无兜底、无持续改进 |

## 最高准则

> 一个 Agent 系统从故障中恢复消耗的资源，绝不应超过其第一次成功尝试所消耗的资源。