// Refreshes src/data/catalog.json, the list of characters and weapons used for icons and names.
// Source: the community Project Amber (Yatta) API. Run with `npm run update-catalog`.
import { writeFile } from 'node:fs/promises';

const BASE = 'https://gi.yatta.moe/api/v2/en';
const OUTPUT = new URL('../src/data/catalog.json', import.meta.url);

async function load(kind) {
  const response = await fetch(`${BASE}/${kind}`);
  if (!response.ok) throw new Error(`${kind}: HTTP ${response.status}`);
  const json = await response.json();
  const items = json?.data?.items;
  if (!items || typeof items !== 'object') throw new Error(`${kind}: unexpected response shape`);
  return Object.values(items);
}

const byId = (a, b) => a[0] - b[0];
const [avatars, weapons] = await Promise.all([load('avatar'), load('weapon')]);

// Rows are [id, rank, name, icon]. Wishes only ever drop 3-5 star weapons and 4-5 star characters.
const characters = avatars
  .filter((item) => item.rank >= 4 && item.name && item.icon)
  .map((item) => [item.id, item.rank, item.name, item.icon])
  .sort(byId);
const weaponRows = weapons
  .filter((item) => item.rank >= 3 && item.name && item.icon)
  .map((item) => [item.id, item.rank, item.name, item.icon])
  .sort(byId);

if (characters.length < 50 || weaponRows.length < 100) {
  throw new Error(`Suspiciously small catalog (${characters.length} characters, ${weaponRows.length} weapons); not writing.`);
}

const catalog = {
  generatedAt: new Date().toISOString().slice(0, 10),
  characters,
  weapons: weaponRows,
};
await writeFile(OUTPUT, JSON.stringify(catalog) + '\n');
console.log(`Wrote ${characters.length} characters and ${weaponRows.length} weapons to src/data/catalog.json`);
