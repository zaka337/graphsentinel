/** Only a path inside this application, so a crafted link cannot send someone elsewhere after signing in. */
export function safePath(path: string | null): string {
  if (!path?.startsWith("/")) return "/";
  const url = new URL(path, "http://internal.invalid");
  return url.origin === "http://internal.invalid" && url.pathname !== "/login" ? url.pathname + url.search : "/";
}
