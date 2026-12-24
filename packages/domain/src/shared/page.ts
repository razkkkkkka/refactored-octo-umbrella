/** Longer lists are read page by page. The next page starts after the last row's identifier, so no name ends up in a web address. */
export const pageSize = 25;

export interface Page<T> {
  items: T[];
  /** Asks for the next page. Null on the last one. */
  next: string | null;
}

/** Turns up to `pageSize + 1` rows into a page: the extra row only shows that there is more. */
export function toPage<T extends { id: string }>(rows: T[]): Page<T> {
  const items = rows.slice(0, pageSize);
  return { items, next: rows.length > pageSize ? items.at(-1)!.id : null };
}
