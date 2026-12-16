export function getAccessPassword(): string | undefined {
  const password = process.env.APP_ACCESS_PASSWORD?.trim();
  return password ? password : undefined;
}

export function isAccessAuthConfigured(): boolean {
  return Boolean(getAccessPassword());
}
