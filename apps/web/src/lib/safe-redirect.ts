/** Only follow redirects inside this site, never to an address placed in a link by someone else */
export function safeRedirect(target: string | null): string {
  if (!target || !target.startsWith('/') || /^\/[/\\]/.test(target)) return '/';
  // The browser drops these characters, which could turn "/\t/evil.com" into "//evil.com"
  return /[\t\n\r\\]/.test(target) ? '/' : target;
}
