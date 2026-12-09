type Handler = (request: Request) => Response | Promise<Response>;

export const reply = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' },
  });

export const apiError = (status: number, code: string) =>
  reply(status, { statusCode: status, code, message: code });

export function mockFetch(handler: Handler) {
  return () => {
    const original = globalThis.fetch;
    globalThis.fetch = (input: RequestInfo | URL, init?: RequestInit) =>
      Promise.resolve(
        handler(input instanceof Request ? input : new Request(input, init)),
      );
    return () => {
      globalThis.fetch = original;
    };
  };
}
