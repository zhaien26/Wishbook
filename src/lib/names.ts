/** Makes item names comparable: case, curly apostrophes and stray spaces do not matter. */
export function normalizeName(name: string): string {
  return name.replace(/[‘’`´]/g, "'").replace(/\s+/g, ' ').trim().toLowerCase();
}
