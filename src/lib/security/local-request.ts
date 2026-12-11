export function isLocalHost(host: string | null | undefined): boolean {
  if (!host) return false;
  const normalized = host.trim().toLowerCase();
  const withoutPort = normalized.startsWith('[')
    ? normalized.slice(0, normalized.indexOf(']') + 1)
    : normalized.split(':')[0];
  return (
    withoutPort === 'localhost' ||
    withoutPort === '127.0.0.1' ||
    withoutPort === '[::1]' ||
    withoutPort === '::1'
  );
}

export function isLocalRequestHeaders(headers: Headers): boolean {
  return isLocalHost(headers.get('host'));
}
