export const METRIC = {
  HTTP_REQUEST_DURATION: 'http_request_duration_seconds',
  HTTP_ERRORS: 'http_errors_total',
  ORDERS_PLACED: 'orders_placed_total',
  BIDS: 'bids_total',
  QUEUE_JOB_DURATION: 'queue_job_duration_seconds',
  QUEUE_JOBS_FAILED: 'queue_jobs_failed_total',
  QUEUE_JOBS_REDRIVEN: 'queue_jobs_redriven_total',
  QUEUE_JOBS_ABANDONED: 'queue_jobs_abandoned_total',
  ORDERS_PAYMENT_RECONCILED: 'orders_payment_reconciled_total',
  OUTBOX_PENDING: 'outbox_pending_events',
  OUTBOX_PUBLISH_LAG: 'outbox_publish_lag_seconds',
  OUTBOX_PUBLISH_FAILURES: 'outbox_publish_failures_total',
  OUTBOX_QUARANTINED: 'outbox_quarantined_events',
  SEARCH_DEGRADED: 'search_degraded_total',
  CACHE_REQUESTS: 'cache_requests_total',
  WS_CONNECTIONS: 'ws_connections',
  REALTIME_MESSAGES: 'realtime_messages_total',
} as const;

export const METRIC_LABEL = {
  METHOD: 'method',
  ROUTE: 'route',
  STATUS: 'status',
  CODE: 'code',
  QUEUE: 'queue',
  RESULT: 'result',
  CACHE: 'cache',
  EVENT: 'event',
} as const;

export const HTTP_DURATION_BUCKETS = [
  0.005, 0.01, 0.025, 0.05, 0.1, 0.25, 0.5, 1, 2.5, 5,
];
export const QUEUE_DURATION_BUCKETS = [
  0.01, 0.05, 0.1, 0.25, 0.5, 1, 2.5, 5, 10, 30,
];

export const UNMATCHED_ROUTE = 'unmatched';
