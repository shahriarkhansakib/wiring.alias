import { getApiRuntime } from './runtime';

export const runtime = 'nodejs';

function handleApiRequest(request: Request): Promise<Response> {
  return Promise.resolve(getApiRuntime().app.fetch(request));
}

export const GET = handleApiRequest;
export const POST = handleApiRequest;
export const PUT = handleApiRequest;
export const PATCH = handleApiRequest;
export const DELETE = handleApiRequest;
export const OPTIONS = handleApiRequest;
export const HEAD = handleApiRequest;
