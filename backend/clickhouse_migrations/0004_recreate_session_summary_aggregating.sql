DROP TABLE IF EXISTS session_summary;
DROP VIEW IF EXISTS session_summary_mv;

CREATE TABLE session_summary (
  session_id String,
  instance_id String,
  instance_name AggregateFunction(any, String),
  request_count AggregateFunction(count),
  first_request_at AggregateFunction(min, DateTime64(3)),
  last_request_at AggregateFunction(max, DateTime64(3))
) ENGINE = AggregatingMergeTree()
ORDER BY (instance_id, session_id);

CREATE MATERIALIZED VIEW session_summary_mv
TO session_summary
AS SELECT
  session_id,
  instance_id,
  anyState(instance_name) AS instance_name,
  countState() AS request_count,
  minState(timestamp) AS first_request_at,
  maxState(timestamp) AS last_request_at
FROM request_log
WHERE session_id != ''
GROUP BY instance_id, session_id;

-- 回填历史数据（MV 不会在此 INSERT 上触发，因为 MV 只响应 request_log 的写入）
INSERT INTO session_summary
SELECT
  session_id,
  instance_id,
  anyState(instance_name),
  countState(),
  minState(timestamp),
  maxState(timestamp)
FROM request_log
WHERE session_id != ''
GROUP BY instance_id, session_id;
