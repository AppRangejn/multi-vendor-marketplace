const metric = (data, name, stat) => data.metrics[name]?.values?.[stat] ?? 0;

const fixed = (value, digits = 1) => Number(value).toFixed(digits);

export function buildSummary(scenario, data, counters) {
  const requests = metric(data, 'http_reqs', 'count');
  const durationSeconds = data.state.testRunDurationMs / 1000;
  const report = {
    scenario,
    durationSeconds: Number(fixed(durationSeconds, 2)),
    vusMax: metric(data, 'vus_max', 'max'),
    requests,
    rps: Number(fixed(metric(data, 'http_reqs', 'rate'), 1)),
    latencyMs: {
      avg: Number(fixed(metric(data, 'http_req_duration', 'avg'))),
      p50: Number(fixed(metric(data, 'http_req_duration', 'med'))),
      p90: Number(fixed(metric(data, 'http_req_duration', 'p(90)'))),
      p95: Number(fixed(metric(data, 'http_req_duration', 'p(95)'))),
      p99: Number(fixed(metric(data, 'http_req_duration', 'p(99)'))),
      max: Number(fixed(metric(data, 'http_req_duration', 'max'))),
    },
    outcomes: Object.fromEntries(
      counters.map((name) => [name, metric(data, name, 'count')]),
    ),
    unexpectedErrors: metric(data, 'unexpected_errors', 'passes'),
    thresholds: Object.fromEntries(
      Object.entries(data.metrics)
        .filter(([, value]) => value.thresholds)
        .map(([name, value]) => [
          name,
          Object.values(value.thresholds).every((t) => t.ok),
        ]),
    ),
  };
  const lines = [
    `scenario       ${report.scenario}`,
    `duration       ${report.durationSeconds}s, ${report.vusMax} VUs`,
    `requests       ${report.requests} (${report.rps} req/s)`,
    `latency ms     avg ${report.latencyMs.avg} | p50 ${report.latencyMs.p50} | p95 ${report.latencyMs.p95} | p99 ${report.latencyMs.p99} | max ${report.latencyMs.max}`,
    ...Object.entries(report.outcomes).map(
      ([name, count]) => `${name.padEnd(15)}${count}`,
    ),
    `unexpected     ${report.unexpectedErrors}`,
    `thresholds     ${Object.values(report.thresholds).every(Boolean) ? 'passed' : 'FAILED'}`,
  ];
  return {
    stdout: `\n${lines.join('\n')}\n\n`,
    [`/results/${scenario}-summary.json`]: JSON.stringify(report, null, 2),
  };
}
