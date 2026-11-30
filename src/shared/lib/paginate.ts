export const DEFAULT_PAGE_SIZE = 25;

/** Slice rows for one page; `page` is 1-based and clamped into range. */
export function paginate<T>(rows: T[], page: number, pageSize = DEFAULT_PAGE_SIZE) {
  const size = Math.max(1, Math.floor(pageSize) || DEFAULT_PAGE_SIZE);
  const pageCount = Math.max(1, Math.ceil(rows.length / size));
  const current = Math.min(Math.max(1, Math.floor(page) || 1), pageCount);
  const start = (current - 1) * size;
  return {
    page: current,
    pageCount,
    start,
    end: Math.min(start + size, rows.length),
    rows: rows.slice(start, start + size),
  };
}
