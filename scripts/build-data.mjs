// Rebuild the two lists the page loads for place and school suggestions:
//   public/data/cities.tsv   name, state or region code, country code, latitude, longitude; biggest first
//   public/data/schools.tsv  name, "City, ST"
// Sources, installed somewhere outside the project (they are only needed to regenerate these files):
//   all-the-cities@3.1.0 (MIT; GeoNames data, CC BY 4.0)   every US place of 1,000 people or more, elsewhere 15,000 or more
//   us-colleges@1.3.12  (ISC)                               2,289 US colleges and universities
// Usage: node scripts/build-data.mjs <folder that has node_modules with both packages>
import { createRequire } from 'node:module';
import { mkdirSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const from = process.argv[2]; if (!from) { console.error('Say where the source packages are installed.'); process.exit(1); }
const require = createRequire(resolve(from, 'package.json'));
const out = new URL('../public/data/', import.meta.url); mkdirSync(out, { recursive: true });
const clean = s => String(s || '').replace(/[\t\r\n]+/g, ' ').trim();

const cities = require('all-the-cities')
  .filter(c => c.name && (c.country === 'US' ? c.population >= 1000 : c.population >= 15000))
  .sort((a, b) => b.population - a.population)
  // A comma in a name would read as "city, state" when typed back; the capital is the one place spelled that way.
  .map(c => [clean(c.name).replace(/^Washington, D\.C\.$/, 'Washington').replace(/,/g, ''), clean(c.adminCode), c.country, c.loc.coordinates[1].toFixed(2), c.loc.coordinates[0].toFixed(2)].join('\t'));
writeFileSync(new URL('cities.tsv', out), cities.join('\n') + '\n');

const seen = new Set();
const schools = require(resolve(from, 'node_modules/us-colleges/data/us-colleges.json'))
  .map(s => [clean(s.name), [clean(s.city), clean(s.state_abbreviation)].filter(Boolean).join(', ')])
  .filter(([name]) => name && !seen.has(name.toLowerCase()) && seen.add(name.toLowerCase()))
  .sort((a, b) => a[0].localeCompare(b[0]))
  .map(r => r.join('\t'));
writeFileSync(new URL('schools.tsv', out), schools.join('\n') + '\n');
console.log(`${cities.length} places, ${schools.length} schools`);
