import { createServer, type Server } from 'node:http';
import { OPS_ROUTE } from '#common/constants/index.js';
import type { MetricsService } from './metrics.service.js';

export function startOpsServer(
  port: number,
  metrics: MetricsService,
  isHealthy: () => Promise<boolean>,
): Server {
  const server = createServer((req, res) => {
    const reply = (status: number, contentType: string, body: string) =>
      res.writeHead(status, { 'Content-Type': contentType }).end(body);

    if (req.url === `/${OPS_ROUTE.METRICS}`) {
      metrics
        .render()
        .then((body) => reply(200, metrics.contentType, body))
        .catch(() => reply(500, 'text/plain', 'metrics unavailable'));
      return;
    }
    if (req.url === `/${OPS_ROUTE.HEALTH}`) {
      isHealthy()
        .then((ok) =>
          reply(
            ok ? 200 : 503,
            'application/json',
            JSON.stringify({ status: ok ? 'ok' : 'error' }),
          ),
        )
        .catch(() => reply(503, 'application/json', '{"status":"error"}'));
      return;
    }
    reply(404, 'text/plain', 'not found');
  });
  return server.listen(port);
}
