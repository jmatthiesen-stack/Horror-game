// Baut eine portable Windows-Version: Electron für Windows + Spieldateien.
import { downloadArtifact } from '@electron/get';
import { execFileSync } from 'node:child_process';
import { cp, mkdir, readFile, rm, rename, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT = path.join(ROOT, 'dist', 'BlackwoodForest-win64');
const pkg = JSON.parse(await readFile(path.join(ROOT, 'package.json'), 'utf8'));
const electronVersion = pkg.devDependencies.electron.replace(/^[^\d]*/, '');

console.log(`Lade Electron ${electronVersion} für Windows …`);
const zip = await downloadArtifact({
  version: electronVersion,
  artifactName: 'electron',
  platform: 'win32',
  arch: 'x64',
});

await rm(OUT, { recursive: true, force: true });
await mkdir(path.join(ROOT, 'dist'), { recursive: true });
execFileSync('python3', ['-c', `import zipfile,sys; zipfile.ZipFile(sys.argv[1]).extractall(sys.argv[2])`, zip, OUT], { stdio: 'inherit' });

// Electron-Programm umbenennen
await rename(path.join(OUT, 'electron.exe'), path.join(OUT, 'BlackwoodForest.exe'));

// Spiel in resources/app legen
const app = path.join(OUT, 'resources', 'app');
await mkdir(app, { recursive: true });
await cp(path.join(ROOT, 'electron'), path.join(app, 'electron'), { recursive: true });
await cp(path.join(ROOT, 'public'), path.join(app, 'public'), { recursive: true });
await cp(path.join(ROOT, 'server.js'), path.join(app, 'server.js'));
await mkdir(path.join(app, 'node_modules'), { recursive: true });
await cp(path.join(ROOT, 'node_modules', 'three'), path.join(app, 'node_modules', 'three'), { recursive: true });
await cp(path.join(ROOT, 'node_modules', 'ws'), path.join(app, 'node_modules', 'ws'), { recursive: true });
await writeFile(path.join(app, 'package.json'), JSON.stringify({
  name: 'blackwood-forest',
  productName: 'The Curse of Blackwood Forest',
  version: pkg.version,
  main: 'electron/main.cjs',
}, null, 2));

console.log('Fertig:', OUT);
