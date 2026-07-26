/**
 * memory/redact.ts
 * 写入持久记忆前的脱敏工具
 * 防止真实用户数据、IP、密钥、内部 URL 泄漏到记忆库
 */

const REDACT_PATTERNS: Array<{ pattern: RegExp; replacement: string }> = [
  // 邮箱
  { pattern: /[\w.-]+@[\w.-]+\.\w+/g, replacement: '[EMAIL]' },
  // 手机号
  { pattern: /1[3-9]\d{9}/g, replacement: '[PHONE]' },
  // 身份证
  { pattern: /\d{17}[\dXx]/g, replacement: '[ID_CARD]' },
  // IPv4
  { pattern: /\d{1,3}\.\d{1,3}\.\d{1,3}\.\d{1,3}/g, replacement: '[IP]' },
  // AWS Key
  { pattern: /AKIA[0-9A-Z]{16}/g, replacement: '[AWS_KEY]' },
  // OpenAI Key
  { pattern: /sk-[a-zA-Z0-9]{32,}/g, replacement: '[OPENAI_KEY]' },
  // GitHub Token
  { pattern: /ghp_[a-zA-Z0-9]{36}/g, replacement: '[GH_TOKEN]' },
  // 内部 URL（*.internal / *.local）
  { pattern: /https?:\/\/[^\s]+\.(internal|local|corp)/g, replacement: '[INTERNAL_URL]' },
];

export function redactPII<T extends Record<string, any>>(input: T): T {
  const clone = JSON.parse(JSON.stringify(input));
  walk(clone);
  return clone;
}

function walk(obj: any): void {
  if (obj === null || obj === undefined) return;
  if (typeof obj === 'string') {
    let s = obj;
    for (const { pattern, replacement } of REDACT_PATTERNS) {
      s = s.replace(pattern, replacement);
    }
    obj = s;
    return;
  }
  if (Array.isArray(obj)) {
    obj.forEach((item, idx) => {
      if (typeof item === 'string') {
        let s = item;
        for (const { pattern, replacement } of REDACT_PATTERNS) {
          s = s.replace(pattern, replacement);
        }
        obj[idx] = s;
      } else if (typeof item === 'object') {
        walk(item);
      }
    });
    return;
  }
  if (typeof obj === 'object') {
    for (const key of Object.keys(obj)) {
      const val = obj[key];
      if (typeof val === 'string') {
        let s = val;
        for (const { pattern, replacement } of REDACT_PATTERNS) {
          s = s.replace(pattern, replacement);
        }
        obj[key] = s;
      } else if (typeof val === 'object') {
        walk(val);
      }
    }
  }
}