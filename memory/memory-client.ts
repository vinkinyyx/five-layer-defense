/**
 * memory/memory-client.ts
 * 统一记忆客户端：对外暴露四个层级的方法
 */
import { PrismaClient, Outcome, Freshness, MemoryCategory } from '@prisma/client';
import { embeddingProvider } from './embedding-provider';
import { redactPII } from './redact';

const prisma = new PrismaClient();

export class MemoryClient {
  // ────────────── Working Memory ──────────────

  /** 写入工作记忆条目 */
  async writeWorking(sessionId: string, agentId: string, payload: unknown, tokenCount: number) {
    return prisma.workingMemory.create({
      data: {
        sessionId,
        agentId,
        payload: payload as any,
        tokenCount,
        expiresAt: new Date(Date.now() + 4 * 60 * 60 * 1000), // 4h TTL
      },
    });
  }

  /** 读取最近 N 条工作记忆 */
  async readWorking(sessionId: string, limit = 10) {
    return prisma.workingMemory.findMany({
      where: { sessionId, expiresAt: { gt: new Date() } },
      orderBy: { createdAt: 'desc' },
      take: limit,
    });
  }

  /** 会话结束 → 蒸馏到 episodic → 清空 working */
  async distillSession(sessionId: string, summary: DistillInput) {
    // 1. 脱敏
    const redacted = redactPII(summary);

    // 2. 写入 episodic
    const embedding = await embeddingProvider.embed(redacted.task + ' ' + redacted.keyLearning);
    await prisma.episodicMemory.create({
      data: {
        task: redacted.task,
        actions: redacted.actions as any,
        outcome: redacted.outcome as Outcome,
        keyLearning: redacted.keyLearning,
        contextHash: hashContext(redacted.actions),
        tags: redacted.tags,
        embedding: embedding as any,
        expiresAt: new Date(Date.now() + 90 * 24 * 60 * 60 * 1000),
      },
    });

    // 3. 清空 working
    await prisma.workingMemory.deleteMany({ where: { sessionId } });
  }

  // ────────────── Episodic Memory ──────────────

  /**
   * 情景记忆检索：混合检索
   * - BM25（关键词）
   * - 向量（语义）
   * - RRF 融合
   */
  async searchEpisodic(query: string, topK = 5): Promise<EpisodicHit[]> {
    const queryEmbedding = await embeddingProvider.embed(query);

    // PG 函数 hybrid_search_episodic 由 migration 创建
    const results = await prisma.$queryRaw<EpisodicHit[]>`
      SELECT * FROM hybrid_search_episodic(${query}::text, ${queryEmbedding}::vector, ${topK}::int)
    `;
    return results;
  }

  // ────────────── Semantic Memory ──────────────

  async writeSemantic(input: WriteSemanticInput) {
    const embedding = await embeddingProvider.embed(input.content);
    return prisma.semanticMemory.create({
      data: {
        title: input.title,
        content: input.content,
        category: input.category as MemoryCategory,
        source: input.source,
        embedding: embedding as any,
        metadata: input.metadata as any,
      },
    });
  }

  async searchSemantic(query: string, topK = 5): Promise<SemanticHit[]> {
    const queryEmbedding = await embeddingProvider.embed(query);
    const results = await prisma.$queryRaw<SemanticHit[]>`
      SELECT * FROM hybrid_search_semantic(${query}::text, ${queryEmbedding}::vector, ${topK}::int)
    `;
    return results;
  }

  /** 标记废弃 */
  async deprecateSemantic(id: string) {
    return prisma.semanticMemory.update({
      where: { id },
      data: {
        freshness: Freshness.DEPRECATED,
        archivedAt: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
      },
    });
  }

  // ────────────── Procedural Memory ──────────────

  /** 记录 Skill 调用结果 */
  async recordSkillCall(skillName: string, success: boolean, durationMs: number) {
    const existing = await prisma.proceduralMemory.findUnique({ where: { skillName } });
    if (!existing) {
      return prisma.proceduralMemory.create({
        data: {
          skillName,
          skillPath: `skills/${skillName}`,
          callCount: 1,
          successCount: success ? 1 : 0,
          failCount: success ? 0 : 1,
          avgDurationMs: durationMs,
          lastCalledAt: new Date(),
        },
      });
    }
    const newCount = existing.callCount + 1;
    return prisma.proceduralMemory.update({
      where: { skillName },
      data: {
        callCount: newCount,
        successCount: existing.successCount + (success ? 1 : 0),
        failCount: existing.failCount + (success ? 0 : 1),
        avgDurationMs: Math.round((existing.avgDurationMs * existing.callCount + durationMs) / newCount),
        lastCalledAt: new Date(),
      },
    });
  }

  async getSkillMetrics(skillName: string) {
    return prisma.proceduralMemory.findUnique({ where: { skillName } });
  }
}

// ────────────── Types ──────────────

export interface DistillInput {
  task: string;
  actions: string[];
  outcome: 'SUCCESS' | 'FAILURE' | 'PARTIAL';
  keyLearning: string;
  tags: string[];
}

export interface WriteSemanticInput {
  title: string;
  content: string;
  category: keyof typeof MemoryCategory;
  source?: string;
  metadata?: Record<string, unknown>;
}

export interface EpisodicHit {
  id: string;
  task: string;
  key_learning: string;
  outcome: string;
  score: number;
}

export interface SemanticHit {
  id: string;
  title: string;
  content: string;
  freshness: string;
  score: number;
}

function hashContext(actions: unknown[]): string {
  const crypto = require('crypto');
  return crypto.createHash('sha256').update(JSON.stringify(actions)).digest('hex').slice(0, 32);
}

export const memory = new MemoryClient();