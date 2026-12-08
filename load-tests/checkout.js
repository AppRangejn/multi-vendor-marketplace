import http from 'k6/http';
import { check } from 'k6';
import exec from 'k6/execution';
import { Counter, Rate } from 'k6/metrics';
import { buildSummary } from './lib/summary.js';

const BASE_URL = __ENV.BASE_URL || 'http://localhost:3000';
const fixture = JSON.parse(open('/results/fixtures-checkout.json'));

const placed = new Counter('orders_placed');
const soldOut = new Counter('out_of_stock');
const unexpected = new Rate('unexpected_errors');

export const options = {
  summaryTrendStats: ['avg', 'min', 'med', 'p(90)', 'p(95)', 'p(99)', 'max'],
  scenarios: {
    flash_sale: {
      executor: 'shared-iterations',
      vus: 100,
      iterations: fixture.buyers.length,
      maxDuration: '60s',
    },
  },
  thresholds: {
    unexpected_errors: ['rate==0'],
    orders_placed: [`count==${fixture.stock}`],
    out_of_stock: [`count==${fixture.buyers.length - fixture.stock}`],
    'http_req_duration{endpoint:checkout}': ['p(95)<1000'],
  },
};

export default function () {
  const buyer = fixture.buyers[exec.scenario.iterationInTest];
  const res = http.post(`${BASE_URL}/api/v1/checkout`, '{}', {
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${buyer.token}`,
      'Idempotency-Key': `k6-checkout-${buyer.id}`,
    },
    tags: { endpoint: 'checkout' },
    responseCallback: http.expectedStatuses(201, 409),
  });

  const soldOutResponse =
    res.status === 409 && res.json('code') === 'OUT_OF_STOCK';
  if (res.status === 201) placed.add(1);
  if (soldOutResponse) soldOut.add(1);
  unexpected.add(!(res.status === 201 || soldOutResponse));
  check(res, {
    'placed or sold out': () => res.status === 201 || soldOutResponse,
  });
}

export function handleSummary(data) {
  return buildSummary('checkout', data, ['orders_placed', 'out_of_stock']);
}
