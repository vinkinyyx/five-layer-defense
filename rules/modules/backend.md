# Backend Module Rules

> 适用范围：`src/backend/**` 目录下所有代码

## 文件边界

- 可写：`src/backend/**`、`src/shared/types/**`、`src/shared/api/**`
- 只读：`src/database/**`（数据库 schema 由 DBA Agent 维护）
- 禁止：跨服务直接调用（统一通过 tRPC 边界）

## API 设计规范

- 所有 tRPC procedure 必须定义 Zod schema 输入校验
- 返回类型必须显式标注（启用 tRPC inferred types）
- 错误处理：使用 tRPC error codes（`UNAUTHORIZED`/`NOT_FOUND` 等），禁止返回原始 Error
- 分页：cursor-based，禁止 offset
- 日志：使用 `pino` 结构化日志，禁止 `console.log`

## 业务逻辑分层

```
router/        # tRPC 路由层（薄）
  ↓
service/       # 业务逻辑层（核心）
  ↓
repository/    # 数据访问层（Prisma）
```

- Router 只做参数解析 + 调用 service，禁止直接访问数据库
- Service 之间通过依赖注入调用，禁止循环依赖
- Repository 封装 Prisma 查询，禁止向外暴露 Prisma client

## 禁止清单

- ❌ 内联 SQL（必须 Prisma 或参数化查询）
- ❌ 硬编码密钥 / Token / 连接字符串
- ❌ 在 service 中直接 `req` / `res`（解耦 transport）
- ❌ 同步阻塞操作（fs / 网络）放在主流程
- ❌ 引入 Express / Fastify（统一 tRPC + Next.js Route Handlers）

## 成功标准

- [ ] `pnpm typecheck` 通过
- [ ] 所有 procedure 有 Zod 校验
- [ ] service 层覆盖率 ≥ 85%
- [ ] 通过 k6 压测：1000 QPS 下 P99 < 200ms