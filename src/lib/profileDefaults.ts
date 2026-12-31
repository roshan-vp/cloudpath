export const DEFAULT_IDENTITY_STATEMENT = 'BCA → Cloud/DevOps engineer.';

export function normalizeIdentityStatement(raw: unknown): string {
  return typeof raw === 'string' && raw.trim().length > 0
    ? raw.trim()
    : DEFAULT_IDENTITY_STATEMENT;
}
