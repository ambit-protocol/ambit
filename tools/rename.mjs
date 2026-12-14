// SPDX-License-Identifier: Apache-2.0
// Create a separate, unpublished draft without changing the v1 wire format.
import { copyFileSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const name = process.argv[2];
if (process.argv.length !== 3 || !/^[a-z][a-z0-9-]{0,62}$/.test(name)) {
  throw new Error('Use node tools/rename.mjs <lowercase-name> with letters, digits and hyphens');
}
const source = fileURLToPath(new URL('../', import.meta.url));
const destination = resolve(source, '..', name);
const read = file => readFileSync(join(source, file), 'utf8');
const pkg = JSON.parse(read('package.json'));
const heading = '# ' + pkg.name + '\n';
const readme = read('README.md');
if (!pkg.private || !readme.startsWith(heading)) throw new Error('Expected a matching private draft');
mkdirSync(destination);
for (const item of ['.github/workflows', 'examples', 'profiles', 'src', 'test', 'test-vectors', 'tools']) {
  for (const entry of readdirSync(join(source, item), { recursive: true, withFileTypes: true })) {
    if (!entry.isFile()) continue;
    const file = join(entry.parentPath, entry.name);
    const target = join(destination, relative(source, file));
    mkdirSync(dirname(target), { recursive: true });
    copyFileSync(file, target);
  }
}
for (const file of ['MANIFEST.json', 'LICENSE', 'NOTICE', 'CHANGELOG.md', 'CONTRIBUTING.md', 'GOVERNANCE.md',
  'IMPLEMENTING.md', 'PROVENANCE.md', 'RELEASING.md', 'SECURITY.md', 'cli.mjs']) {
  copyFileSync(join(source, file), join(destination, file));
}
writeFileSync(join(destination, 'README.md'), '# ' + name + '\n' + readme.slice(heading.length));
writeFileSync(join(destination, 'package.json'), JSON.stringify({ ...pkg, name }, null, 2) + '\n');
console.log(destination);
