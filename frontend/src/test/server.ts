import { vi } from 'vitest';

export const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' },
  });

export function mockServer(
  handler: (request: Request) => Response | Promise<Response>,
) {
  const calls: Request[] = [];
  vi.stubGlobal(
    'fetch',
    vi.fn((request: Request) => {
      calls.push(request);
      return Promise.resolve(handler(request));
    }),
  );
  return calls;
}
