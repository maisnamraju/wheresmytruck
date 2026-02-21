import { SQL, sql, asc, desc } from 'drizzle-orm';
import type { PgTable, PgColumn } from 'drizzle-orm/pg-core';

export interface PaginationParams {
  page: number;
  limit: number;
  search?: string;
  sort?: string;
  order?: 'asc' | 'desc';
}

export interface PaginatedResult<T> {
  data: T[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

export function getPaginationOffset(page: number, limit: number): number {
  return (page - 1) * limit;
}

export function getSortOrder(column: PgColumn, order: 'asc' | 'desc' = 'asc') {
  return order === 'desc' ? desc(column) : asc(column);
}

export function buildSearchCondition(columns: PgColumn[], search: string): SQL | undefined {
  if (!search || search.trim() === '') return undefined;
  const term = `%${search.trim().toLowerCase()}%`;
  const conditions = columns.map((col) => sql`lower(${col}) like ${term}`);
  return sql.join(conditions, sql` or `);
}

export function paginatedResponse<T>(
  data: T[],
  total: number,
  page: number,
  limit: number
): PaginatedResult<T> {
  return {
    data,
    total,
    page,
    limit,
    totalPages: Math.ceil(total / limit),
  };
}
