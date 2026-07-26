# Database Module Rules

> 适用范围：`src/database/**` 目录、`prisma/schema.prisma`、所有迁移文件

## 文件边界

- 可写：`prisma/**`、`src/database/**`
- 只读：业务代码（变更必须通过 Planner 评审）
- 禁止：直接执行 SQL DDL（必须通过 Prisma migrate）

## Schema 变更流程

1. 修改 `prisma/schema.prisma`
2. 执行 `pnpm prisma migrate dev --name <change_description>`
3. 生成迁移文件必须经过 DBA Reviewer 审查
4. 大表变更（>100 万行）必须先 `skills/db-migration` 走迁移 Skill
5. 所有变更必须**先备份后变更**

## 命名规范

- 表名：snake_case 复数（`users`、`order_items`）
- 主键：`id` (UUID v7)
- 外键：`<table_singular>_id`（`user_id`）
- 时间戳：`created_at` / `updated_at` / `deleted_at`（软删）
- 索引：`<table>_<column>_<suffix>`（`users_email_unique`）

## 禁止清单

- ❌ 在生产库直接执行 `DROP TABLE` / `TRUNCATE`
- ❌ 不带 WHERE 的 UPDATE / DELETE
- ❌ 在业务代码中拼接 SQL（必须参数化）
- ❌ 跳过迁移直接改 schema（必须走 migrate 流程）
- ❌ 修改已上线的迁移文件（必须新建迁移）

## 性能约束

- 单表行数 > 1000 万考虑分区
- 单索引列数 > 5 考虑复合索引优化
- 慢查询 > 100ms 必须有索引支撑