# 安全审查规则

## 阻塞级（blocker）

### 密钥与凭证
- 任何位置硬编码 API Key / Token / 密码
- `.env` 文件被提交
- 私钥文件被提交
- 数据库连接字符串含密码

### 注入漏洞
- SQL 字符串拼接（必须参数化）
- NoSQL 注入（$where / $regex 直接拼接用户输入）
- 命令注入（exec 接收未净化输入）
- 模板注入

### 认证授权
- 缺少认证的敏感接口
- 权限校验绕过（如直接信任前端传入的 user_id）
- JWT 未验证签名 / 使用 `alg: none`

### 数据暴露
- 日志中打印敏感数据（密码、Token、PII）
- 错误信息泄露内部路径 / 堆栈
- API 返回多余字段（如密码 hash）

### 加密
- 使用 MD5 / SHA1 存储密码
- 自实现加密算法
- 硬编码 IV / 盐

## 严重级（major）

- CSRF 防护缺失（mutation 接口）
- XSS 风险（v-html / dangerouslySetInnerHTML 接收用户输入）
- 不安全的反序列化
- CORS 配置过宽
- 文件上传未校验类型 / 大小

## 警告级（warning）

- 缺少 rate limiting
- 缺少审计日志
- 依赖含有已知 CVE（需评估升级）