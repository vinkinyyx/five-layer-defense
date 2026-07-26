# Skills —— 三层渐进式披露机制

## 设计原则

Skill 是**软件资产**，不是 Prompt 片段。三层披露机制最大化 Token 效率：

| 层 | 文件 | 加载时机 | Token 量 |
|----|------|---------|---------|
| ① | `skill.yaml` | Agent 启动时一次性预加载 | ~200 / Skill |
| ② | `SKILL.md` | 触发匹配时按需加载 | ~2K / Skill |
| ③ | `references/**` | 执行过程中按需引用 | 按实际引用 |

## 当前已注册 Skill

| Skill | 版本 | 类别 | 风险等级 |
|-------|------|------|---------|
| `deploy-to-staging` | 1.2.0 | deploy | 中 |
| `db-migration` | 1.0.0 | database | 高 |
| `code-review` | 1.5.0 | review | 低 |
| `incident-response` | 1.0.0 | ops | 高 |

## Skill 治理矩阵

| 治理维度 | 规则 |
|---------|------|
| 版本管理 | Semantic Versioning；major 变更需审核 |
| 审核流程 | 新 Skill 需通过测试 + 安全审查 + 性能评估 |
| 权限控制 | 每个 Skill 声明所需权限；最小权限原则 |
| 模型解耦 | Skill 不绑定特定模型；声明能力需求而非模型名 |
| 废弃流程 | 标记 deprecated → 30 天迁移期 → 归档 |
| 性能监控 | 调用频次 / 成功率 / 平均耗时由 Procedural Memory 追踪 |

## 新增 Skill 的步骤

1. 创建目录：`skills/<new-skill>/`
2. 编写 `skill.yaml`（元数据 + 触发条件 + 权限）
3. 编写 `SKILL.md`（使用说明 + 边界）
4. 添加 `references/`（按需资源）
5. 在 Procedural Memory 表注册
6. 提交 PR 走审核流程