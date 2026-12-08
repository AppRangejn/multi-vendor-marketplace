import http from 'k6/http';
import { check, sleep } from 'k6';
import exec from 'k6/execution';
import { Counter, Rate } from 'k6/metrics';
import { buildSummary } from './lib/summary.js';

const BASE_URL = __ENV.BASE_URL || 'http://localhost:3000';
const fixture = JSON.parse(open('/results/fixtures-bidding.json'));

const accepted = new Counter('bids_accepted');
const outbid = new Counter('bids_too_low');
const throttled = new Counter('bids_throttled');
const unexpected = new Rate('unexpected_errors');

export const options = {
  summaryTrendStats: ['avg', 'min', 'med', 'p(90)', 'p(95)', 'p(99)', 'max'],
  scenarios: {
    contested_auction: {
      executor: 'ramping-vus',
      startVUs: 0,
      stages: [
        { duration: '10s', target: fixture.bidders.length },
        { duration: '30s', target: fixture.bidders.length },
        { duration: '5s', target: 0 },
      ],
      gracefulRampDown: '5s',
    },
  },
  thresholds: {
    unexpected_errors: ['rate<0.01'],
    'http_req_duration{endpoint:bid}': ['p(95)<500'],
    bids_accepted: ['count>0'],
  },
};

let knownMinimum = fixture.startPrice;

export default function () {
  const bidder =
    fixture.bidders[(exec.vu.idInTest - 1) % fixture.bidders.length];
  const raise = Math.floor(Math.random() * 3) * fixture.bidStep;
  const amount = knownMinimum + raise;
  const res = http.post(
    `${BASE_URL}/api/v1/auctions/${fixture.auctionId}/bids`,
    JSON.stringify({ amount }),
    {
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${bidder.token}`,
        'Idempotency-Key': `k6-bid-${exec.vu.idInTest}-${exec.vu.iterationInScenario}-${Date.now()}`,
      },
      tags: { endpoint: 'bid' },
      responseCallback: http.expectedStatuses(201, 422, 429),
    },
  );

  const body = res.status === 201 || res.status === 422 ? res.json() : null;
  if (res.status === 201) {
    accepted.add(1);
    knownMinimum = body.auction.minNextBid;
  } else if (res.status === 422 && body.code === 'BID_TOO_LOW') {
    outbid.add(1);
    knownMinimum = body.details.minNextBid;
  } else if (res.status === 429) {
    throttled.add(1);
  }
  unexpected.add(
    !(
      res.status === 201 ||
      res.status === 429 ||
      (res.status === 422 && body.code === 'BID_TOO_LOW')
    ),
  );
  check(res, {
    'bid answered as designed': (r) => [201, 422, 429].includes(r.status),
  });
  sleep(0.5 + Math.random() * 0.5);
}

export function handleSummary(data) {
  return buildSummary('bidding', data, [
    'bids_accepted',
    'bids_too_low',
    'bids_throttled',
  ]);
}
