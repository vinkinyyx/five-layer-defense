# Deploy to Staging Skill

> ② 第二层：完整使用说明（触发后按需加载，~2K Token）

## 适用场景

- 合并 PR 后自动部署到 staging
- 测试环境手动发布
- 集成测试前准备环境

## 前置检查

在执行本 Skill 前，必须满足：

- [ ] 当前分支已合并或即将合并到 `main`
- [ ] CI 已全绿（lint / typecheck / test）
- [ ] 数据库迁移已生成（若有 schema 变更）
- [ ] 已通知团队部署窗口

## 执行步骤

### 1. 备份当前 staging

```bash
ssh staging "pg_dump -Fc prod_db > /backup/staging_$(date +%Y%m%d_%H%M%S).dump"
```

### 2. 构建镜像

```bash
docker build -t app:staging-${BUILD_ID} .
docker push registry.internal/app:staging-${BUILD_ID}
```

### 3. 数据库迁移（如有）

```bash
# 调用 skills/db-migration
```

### 4. 滚动部署

```bash
ssh staging "cd /app && docker-compose pull && docker-compose up -d --no-deps --scale app=3"
```

### 5. 健康检查

等待 30 秒，循环检查 `/healthz` 返回 200。

### 6. 冒烟测试

若 `run_smoke_test=true`，执行：

```bash
pnpm test:e2e --env=staging
```

## 失败处理

| 现象 | 动作 |
|------|------|
| 健康检查失败 | 自动回滚到上一个镜像 |
| 冒烟测试失败 | 自动回滚 + 通知负责人 |
| 迁移失败 | 停止部署，保留旧版本 |

## 回滚方案

参考 `references/rollback-procedure.md`。

## 边界

- 仅部署到 staging；生产部署走手动审批
- 不修改数据库 schema（仅执行迁移）
- 不清理 staging 数据