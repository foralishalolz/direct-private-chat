import { HttpError } from './access';

// A regular form post must work even if the browser never runs the page scripts.
// Keep the JSON session API separate and accept only same-origin account forms here.
export async function sameOriginForm(req: Request) {
  const origin = req.headers.get('origin');
  // With no-referrer, native form submissions can have Origin: null.
  if (
    req.headers.get('sec-fetch-site') !== 'same-origin' ||
    (origin && origin !== 'null' && origin !== new URL(req.url).origin && origin !== process.env.APP_ORIGIN)
  )
    throw new HttpError('Invalid origin.', 403);
  const length = Number(req.headers.get('content-length'));
  if (!Number.isInteger(length) || length < 1 || length > 8192) throw new HttpError('Invalid request size.', 413);
  return req.formData();
}
