import { Injectable } from '@nestjs/common';
import {
  collectDefaultMetrics,
  Counter,
  Gauge,
  Histogram,
  Registry,
} from 'prom-client';
import {
  APP_NAME,
  HTTP_DURATION_BUCKETS,
  METRIC,
  METRIC_LABEL as L,
  QUEUE_DURATION_BUCKETS,
} from '#common/constants/index.js';

@Injectable()
export class MetricsService {
  readonly registry = new Registry();

  readonly httpRequestDuration = new Histogram({
    name: METRIC.HTTP_REQUEST_DURATION,
    help: 'HTTP request duration in seconds',
    labelNames: [L.METHOD, L.ROUTE, L.STATUS],
    buckets: HTTP_DURATION_BUCKETS,
    registers: [this.registry],
  });

  readonly httpErrors = new Counter({
    name: METRIC.HTTP_ERRORS,
    help: 'HTTP error responses by status and error code',
    labelNames: [L.STATUS, L.CODE],
    registers: [this.registry],
  });

  readonly ordersPlaced = new Counter({
    name: METRIC.ORDERS_PLACED,
    help: 'Orders placed through checkout',
    registers: [this.registry],
  });

  readonly bids = new Counter({
    name: METRIC.BIDS,
    help: 'Bids by result (accepted or rejection code)',
    labelNames: [L.RESULT],
    registers: [this.registry],
  });

  readonly queueJobDuration = new Histogram({
    name: METRIC.QUEUE_JOB_DURATION,
    help: 'Queue job processing time in seconds',
    labelNames: [L.QUEUE, L.RESULT],
    buckets: QUEUE_DURATION_BUCKETS,
    registers: [this.registry],
  });

  readonly queueJobsFailed = new Counter({
    name: METRIC.QUEUE_JOBS_FAILED,
    help: 'Queue jobs that exhausted all attempts',
    labelNames: [L.QUEUE],
    registers: [this.registry],
  });

  readonly queueJobsRedriven = new Counter({
    name: METRIC.QUEUE_JOBS_REDRIVEN,
    help: 'Failed queue jobs moved back to the queue by the redrive sweep',
    labelNames: [L.QUEUE],
    registers: [this.registry],
  });

  readonly queueJobsAbandoned = new Counter({
    name: METRIC.QUEUE_JOBS_ABANDONED,
    help: 'Failed queue jobs left alone after reaching the redrive limit',
    labelNames: [L.QUEUE],
    registers: [this.registry],
  });

  readonly ordersPaymentReconciled = new Counter({
    name: METRIC.ORDERS_PAYMENT_RECONCILED,
    help: 'Orders settled by the payment reconciliation sweep',
    labelNames: [L.RESULT],
    registers: [this.registry],
  });

  readonly outboxPending = new Gauge({
    name: METRIC.OUTBOX_PENDING,
    help: 'Outbox events not yet published',
    registers: [this.registry],
  });

  readonly outboxQuarantined = new Gauge({
    name: METRIC.OUTBOX_QUARANTINED,
    help: 'Outbox events set aside after failing while other events were published',
    registers: [this.registry],
  });

  readonly outboxPublishLag = new Histogram({
    name: METRIC.OUTBOX_PUBLISH_LAG,
    help: 'Seconds between an outbox event being written and published',
    buckets: QUEUE_DURATION_BUCKETS,
    registers: [this.registry],
  });

  readonly outboxPublishFailures = new Counter({
    name: METRIC.OUTBOX_PUBLISH_FAILURES,
    help: 'Outbox events that failed to reach the queue on a relay attempt',
    registers: [this.registry],
  });

  readonly searchDegraded = new Counter({
    name: METRIC.SEARCH_DEGRADED,
    help: 'Catalog queries served by the Postgres fallback',
    registers: [this.registry],
  });

  readonly cacheRequests = new Counter({
    name: METRIC.CACHE_REQUESTS,
    help: 'Cache lookups by cache name and result (hit, miss, error)',
    labelNames: [L.CACHE, L.RESULT],
    registers: [this.registry],
  });

  readonly wsConnections = new Gauge({
    name: METRIC.WS_CONNECTIONS,
    help: 'Open WebSocket connections',
    registers: [this.registry],
  });

  readonly realtimeMessages = new Counter({
    name: METRIC.REALTIME_MESSAGES,
    help: 'Realtime messages pushed to Socket.IO rooms by event',
    labelNames: [L.EVENT],
    registers: [this.registry],
  });

  constructor() {
    this.registry.setDefaultLabels({ app: APP_NAME });
    collectDefaultMetrics({ register: this.registry });
  }

  get contentType(): string {
    return this.registry.contentType;
  }

  render(): Promise<string> {
    return this.registry.metrics();
  }
}
