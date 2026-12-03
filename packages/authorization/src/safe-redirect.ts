/**
 * Where to send someone after sign-in, from an untrusted `?next=` value: a path on this same
 * site, or "/" when the value is missing or points anywhere else.
 *
 * String checks are not enough: the URL parser drops tabs and newlines, so "/\t/evil.com" (from
 * `?next=/%09/evil.com`) becomes "//evil.com", another site. So the value is parsed exactly as
 * the browser will parse it, against this origin, and kept only when the origin is unchanged.
 * The result is rebuilt from the parsed path, so what the router gets is what was checked.
 */
export function safeRedirectPath(value: string | null | undefined, origin: string): string {
  if (!value || !value.startsWith("/") || /[\\\u0000-\u001f\u007f]/.test(value)) return "/";
  let parsed: URL;
  try {
    parsed = new URL(value, origin);
  } catch {
    return "/";
  }
  if (parsed.origin !== new URL(origin).origin) return "/";
  const path = `${parsed.pathname}${parsed.search}${parsed.hash}`;
  // "//x" would again be read as another site wherever it is resolved later.
  return path.startsWith("//") ? "/" : path;
}
