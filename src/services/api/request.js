const BASE = import.meta.env.VITE_API_URL || '/api';

let signedOut = () => {};
/** What to do when the server no longer knows this person. */
export const onSignedOut = (fn) => { signedOut = fn; };

/** One request to the TestDeck server. Throws an error whose message can be shown, with `code` and `conflict`. */
export async function request(path, { method = 'GET', body, headers } = {}) {
  let res;
  try {
    // The server refuses changes without X-TestDeck. Other websites cannot add it.
    res = await fetch(BASE + path, { method, headers: { 'X-TestDeck': '1', ...(body !== undefined && { 'Content-Type': 'application/json' }), ...headers }, ...(body !== undefined && { body: JSON.stringify(body) }) });
  } catch {
    throw new Error('The server cannot be reached. Check that it is running and try again.');
  }
  const answer = await res.json().catch(() => null);
  if (res.ok) return answer;
  const err = new Error(answer?.error || (res.status >= 500 ? 'The TestDeck server is not running or has a problem. Start it and try again.' : `The server returned an error (${res.status}).`));
  err.code = answer?.code;
  err.conflict = res.status === 409 && ['conflict', 'id-taken'].includes(answer?.code);
  if (err.code === 'signed-out') signedOut();
  throw err;
}
