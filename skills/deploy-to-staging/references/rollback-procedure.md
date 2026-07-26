# Rollback Procedure — staging 部署回滚

## 触发条件

- 健康检查连续 3 次失败
- 冒烟测试失败率 > 30%
- 关键接口 5xx 率 > 5%
- 主动人工触发

## 回滚步骤

```bash
# 1. 记录当前镜像版本（用于事后分析）
ssh staging "docker images --format '{{.Repository}}:{{.Tag}}' | grep staging" > /tmp/failed-deploy.log

# 2. 切换到上一个稳定版本
PREVIOUS_TAG=$(ssh staging "docker images --format '{{.Repository}}:{{.Tag}}' | grep staging | sed -n '2p'")
ssh staging "cd /app && sed -i 's/app:staging-current/app:${PREVIOUS_TAG}/' docker-compose.yml"

# 3. 重启服务
ssh staging "cd /app && docker-compose up -d --no-deps"

# 4. 验证恢复
sleep 30
curl -f https://staging.example.com/healthz || (echo "回滚失败" && exit 1)

# 5. 通知
curl -X POST $SLACK_WEBHOOK -d '{"text": "⚠️ staging 部署失败，已自动回滚到 '"$PREVIOUS_TAG"'"}'
```

## 事后分析

回滚完成后 1 小时内必须完成：

1. 收集失败 Deploy 的 Trace 日志
2. 更新 `Bad Case` 库
3. 生成 Guardrail 更新建议
4. 复盘并写 Post-mortem