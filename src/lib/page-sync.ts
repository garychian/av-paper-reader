/** Build a translation-page to original-page map from explicit page headings. */
export function pageMapFromText(pages: string[], originalPageCount: number): Array<number | null> | null {
  const result: Array<number | null> = [];
  let previous: number | null = null;
  let found = false;
  for (const text of pages) {
    const matches = [...text.matchAll(/原论文第\s*(\d+)\s*页/g)];
    if (matches.length > 1) return null;
    if (matches.length === 1) {
      const page = Number(matches[0][1]);
      if (page < 1 || page > originalPageCount || (previous !== null && page <= previous)) return null;
      previous = page;
      found = true;
    }
    result.push(previous);
  }
  return found ? result : null;
}

/** Choose the first translation page corresponding to an original page. */
export function translationPageForOriginal(mapping: Array<number | null>, page: number): number | null {
  const index = mapping.indexOf(page);
  return index === -1 ? null : index + 1;
}
