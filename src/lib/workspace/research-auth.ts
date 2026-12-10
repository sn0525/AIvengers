export function researchPasscodeRequired(): boolean {
  return Boolean(process.env.RESEARCH_PASSCODE?.trim());
}

export function isResearchAuthorized(value: string | null): boolean {
  const required = process.env.RESEARCH_PASSCODE?.trim();
  if (!required) return true;
  return value === required;
}
