# Deploy Module Rules

> 适用范围：CI/CD 配置、Docker 镜像、部署脚本、运维相关

## 文件边界

- 可写：`.github/workflows/**`、`Dockerfile`、`docker-compose*.yml`、`infra/**`
- 敏感操作：所有生产环境部署必须走 `skills/deploy-to-staging` 或 `skills/incident-response`

## 部署流程

1. 提交 PR → CI 自动跑测试 + lint + typecheck
2. 合并到 main → 自动构建 staging 镜像
3. 自动部署到 staging → 跑冒烟测试
4. 手动审批 → 部署到 production
5. 部署后监控 30 分钟，异常自动回滚

## 环境分级

| 环境 | 用途 | 部署方式 | 数据 |
|------|------|---------|------|
| dev | 本地开发 | docker-compose up | 种子数据 |
| staging | 集成测试 | CI 自动 | 脱敏副本 |
| production | 生产 | 手动审批 + 蓝绿 | 真实数据 |

## 禁止清单

- ❌ 直接 SSH 到生产服务器手动改东西
- ❌ 在 CI 中硬编码密钥（统一从 secrets 注入）
- ❌ 跳过 staging 直接部署到 production
- ❌ 在生产环境执行破坏性操作（清表、删索引等）
- ❌ 修改正在运行的容器内部文件

## 成功标准

- [ ] 所有 workflow 有超时设置（≤ 30 min）
- [ ] 所有 secret 通过 GitHub Secrets 注入
- [ ] 部署后冒烟测试通过
- [ ] 回滚脚本测试通过