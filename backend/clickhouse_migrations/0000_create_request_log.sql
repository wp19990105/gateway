CREATE TABLE IF NOT EXISTS request_log (
  timestamp DateTime64(3),
  instance_id String,
  instance_name String,
  upstream_name String,
  method String,
  path String,
  request_body String,
  response_body String,
  status_code UInt16,
  latency_ms UInt32,
  client_ip String,
  error_msg String,
  request_headers String,
  caller_request_headers String,
  response_headers String,
  caller_request_line String,
  upstream_request_line String,
  upstream_response_line String,
  caller_response_line String
) ENGINE = MergeTree()
ORDER BY (timestamp, instance_id);
