export interface RawSqlite {
  prepare(sql: string): { all(...args: unknown[]): Record<string, unknown>[]; run(...args: unknown[]): unknown };
  exec(sql: string): void;
}

export function createD1(): D1Database & { raw: RawSqlite };
