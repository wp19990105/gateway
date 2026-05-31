CREATE TABLE IF NOT EXISTS session_summary (
  session_id String,
  instance_id String,
  instance_name String,
  request_count UInt64,
  first_request_at DateTime64(3),
  last_request_at DateTime64(3)
) ENGINE = SummingMergeTree()
ORDER BY (instance_id, session_id);

CREATE MATERIALIZED VIEW IF NOT EXISTS session_summary_mv
TO session_summary
AS SELECT
  session_id,
  instance_id,
  any(instance_name) AS instance_name,
  count() AS request_count,
  min(timestamp) AS first_request_at,
  max(timestamp) AS last_request_at
FROM request_log
WHERE session_id != ''
GROUP BY instance_id, session_id;
