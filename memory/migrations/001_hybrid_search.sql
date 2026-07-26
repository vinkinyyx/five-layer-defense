-- memory/migrations/001_hybrid_search.sql
-- 混合检索函数：BM25 + 向量 + RRF 融合

-- 启用扩展
CREATE EXTENSION IF NOT EXISTS pg_trgm;
CREATE EXTENSION IF NOT EXISTS vector;

-- 索引：trigram（BM25 替代）
CREATE INDEX IF NOT EXISTS episodic_task_trgm_idx ON episodic_memory USING gin (task gin_trgm_ops);
CREATE INDEX IF NOT EXISTS episodic_learning_trgm_idx ON episodic_memory USING gin (key_learning gin_trgm_ops);
CREATE INDEX IF NOT EXISTS semantic_content_trgm_idx ON semantic_memory USING gin (content gin_trgm_ops);

-- 索引：向量（IVFFlat，百万级以下够用）
CREATE INDEX IF NOT EXISTS episodic_embedding_idx ON episodic_memory USING ivfflat (embedding vector_cosine_ops) WITH (lists = 100);
CREATE INDEX IF NOT EXISTS semantic_embedding_idx ON semantic_memory USING ivfflat (embedding vector_cosine_ops) WITH (lists = 100);

-- ───────────── 混合检索函数 ─────────────

-- 情景记忆：BM25 + 向量 + RRF
CREATE OR REPLACE FUNCTION hybrid_search_episodic(
  query_text TEXT,
  query_embedding VECTOR(1536),
  top_k INT
) RETURNS TABLE (
  id UUID,
  task TEXT,
  key_learning TEXT,
  outcome TEXT,
  score FLOAT
) AS $$
WITH bm25_results AS (
  SELECT e.id, e.task, e.key_learning, e.outcome::TEXT,
         ts_rank(to_tsvector('simple', e.task || ' ' || e.key_learning),
                 plainto_tsquery('simple', query_text)) AS bm25_score
  FROM episodic_memory e
  WHERE to_tsvector('simple', e.task || ' ' || e.key_learning)
        @@ plainto_tsquery('simple', query_text)
    AND e.expires_at > NOW()
  ORDER BY bm25_score DESC
  LIMIT 50
),
vector_results AS (
  SELECT e.id, e.task, e.key_learning, e.outcome::TEXT,
         1 - (e.embedding <=> query_embedding) AS vector_score
  FROM episodic_memory e
  WHERE e.embedding IS NOT NULL
    AND e.expires_at > NOW()
  ORDER BY e.embedding <=> query_embedding
  LIMIT 50
),
rrf_scores AS (
  SELECT
    COALESCE(b.id, v.id) AS id,
    COALESCE(b.task, v.task) AS task,
    COALESCE(b.key_learning, v.key_learning) AS key_learning,
    COALESCE(b.outcome, v.outcome) AS outcome,
    (COALESCE(1.0 / (60 + ROW_NUMBER() OVER (ORDER BY b.bm25_score DESC)), 0) +
     COALESCE(1.0 / (60 + ROW_NUMBER() OVER (ORDER BY v.vector_score DESC)), 0)) AS score
  FROM bm25_results b
  FULL OUTER JOIN vector_results v ON b.id = v.id
)
SELECT id, task, key_learning, outcome, score::FLOAT
FROM rrf_scores
ORDER BY score DESC
LIMIT top_k;
$$ LANGUAGE SQL;

-- 语义记忆：BM25 + 向量 + RRF（同时只返回 current）
CREATE OR REPLACE FUNCTION hybrid_search_semantic(
  query_text TEXT,
  query_embedding VECTOR(1536),
  top_k INT
) RETURNS TABLE (
  id UUID,
  title VARCHAR(200),
  content TEXT,
  freshness TEXT,
  score FLOAT
) AS $$
WITH bm25_results AS (
  SELECT s.id, s.title, s.content, s.freshness::TEXT,
         ts_rank(to_tsvector('simple', s.title || ' ' || s.content),
                 plainto_tsquery('simple', query_text)) AS bm25_score
  FROM semantic_memory s
  WHERE to_tsvector('simple', s.title || ' ' || s.content)
        @@ plainto_tsquery('simple', query_text)
    AND s.freshness = 'CURRENT'
  ORDER BY bm25_score DESC
  LIMIT 50
),
vector_results AS (
  SELECT s.id, s.title, s.content, s.freshness::TEXT,
         1 - (s.embedding <=> query_embedding) AS vector_score
  FROM semantic_memory s
  WHERE s.embedding IS NOT NULL
    AND s.freshness = 'CURRENT'
  ORDER BY s.embedding <=> query_embedding
  LIMIT 50
),
rrf_scores AS (
  SELECT
    COALESCE(b.id, v.id) AS id,
    COALESCE(b.title, v.title) AS title,
    COALESCE(b.content, v.content) AS content,
    COALESCE(b.freshness, v.freshness) AS freshness,
    (COALESCE(1.0 / (60 + ROW_NUMBER() OVER (ORDER BY b.bm25_score DESC)), 0) +
     COALESCE(1.0 / (60 + ROW_NUMBER() OVER (ORDER BY v.vector_score DESC)), 0)) AS score
  FROM bm25_results b
  FULL OUTER JOIN vector_results v ON b.id = v.id
)
SELECT id, title, content, freshness, score::FLOAT
FROM rrf_scores
ORDER BY score DESC
LIMIT top_k;
$$ LANGUAGE SQL;

-- ───────────── 定时清理过期记忆 ─────────────

-- 建议在 cron 中每日执行：
-- DELETE FROM working_memory WHERE expires_at < NOW();
-- DELETE FROM episodic_memory WHERE expires_at < NOW();
-- UPDATE semantic_memory SET freshness = 'ARCHIVED', archived_at = NOW()
--   WHERE freshness = 'DEPRECATED' AND archived_at < NOW();