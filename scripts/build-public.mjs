import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');
const DIST_DIR = path.join(ROOT_DIR, 'dist');

const ALLOWED_ROOT_FILES = [
  'index.html',
  'movies.html',
  'movie.html',
  'series.html',
  'series-detail.html',
  'bongo-movies.html',
  'analysis.html',
  'article.html',
  'about.html',
  '404.html',
  'robots.txt',
  'sitemap.xml',
  'style.css',
  'script.js',
];

const ALLOWED_DIRS = ['admin', 'assets', 'css', 'images', 'js'];

const FORBIDDEN_DIST_ENTRIES = [
  '.env',
  '.env.example',
  '.git',
  '.gitignore',
  '.netlify',
  'supabase',
  'netlify',
  'scripts',
  'node_modules',
  'README.md',
  'netlify.toml',
];

/**
 * Exclude OS metadata, documentation, SQL, logs, and env-like files even inside allowed dirs.
 */
function isExcludedEntry(name) {
  if (!name || name.startsWith('.')) return true;
  const lower = name.toLowerCase();
  if (lower === 'thumbs.db' || lower === 'desktop.ini') return true;
  if (lower.endsWith('.md') || lower.endsWith('.sql') || lower.endsWith('.log')) return true;
  if (lower === '.env' || lower.includes('.env.')) return true;
  return false;
}

async function copyRootFile(fileName) {
  const src = path.join(ROOT_DIR, fileName);
  const dest = path.join(DIST_DIR, fileName);
  const stat = await fs.lstat(src);
  if (stat.isSymbolicLink() || !stat.isFile()) {
    throw new Error(`Allowlisted root file is missing or not a regular file: ${fileName}`);
  }
  await fs.copyFile(src, dest);
  return 1;
}

async function copyAllowedDir(relDir) {
  const srcDir = path.join(ROOT_DIR, relDir);
  const destDir = path.join(DIST_DIR, relDir);
  const dirStat = await fs.lstat(srcDir);
  if (dirStat.isSymbolicLink() || !dirStat.isDirectory()) {
    throw new Error(`Allowlisted directory is missing or not a directory: ${relDir}`);
  }

  await fs.mkdir(destDir, { recursive: true });
  const entries = await fs.readdir(srcDir, { withFileTypes: true });
  let copiedCount = 0;

  for (const entry of entries) {
    if (entry.isSymbolicLink() || isExcludedEntry(entry.name)) {
      continue;
    }
    const relChild = path.join(relDir, entry.name);
    if (entry.isDirectory()) {
      copiedCount += await copyAllowedDir(relChild);
    } else if (entry.isFile()) {
      const srcFile = path.join(ROOT_DIR, relChild);
      const destFile = path.join(DIST_DIR, relChild);
      await fs.copyFile(srcFile, destFile);
      copiedCount += 1;
    }
  }

  return copiedCount;
}

async function verifyNoForbiddenOutputs() {
  for (const forbidden of FORBIDDEN_DIST_ENTRIES) {
    const candidate = path.join(DIST_DIR, forbidden);
    try {
      await fs.lstat(candidate);
      throw new Error(`Forbidden entry detected in dist/: ${forbidden}`);
    } catch (err) {
      if (err?.code !== 'ENOENT') {
        throw err;
      }
    }
  }

  const walk = async (dir) => {
    const entries = await fs.readdir(dir, { withFileTypes: true });
    for (const entry of entries) {
      if (isExcludedEntry(entry.name)) {
        throw new Error(`Excluded or hidden entry detected in dist/: ${path.join(dir, entry.name)}`);
      }
      if (entry.isDirectory()) {
        await walk(path.join(dir, entry.name));
      }
    }
  };
  await walk(DIST_DIR);
}

async function main() {
  await fs.rm(DIST_DIR, { recursive: true, force: true });
  await fs.mkdir(DIST_DIR, { recursive: true });

  let totalFiles = 0;
  for (const fileName of ALLOWED_ROOT_FILES) {
    totalFiles += await copyRootFile(fileName);
  }
  for (const dirName of ALLOWED_DIRS) {
    totalFiles += await copyAllowedDir(dirName);
  }

  await verifyNoForbiddenOutputs();
  console.log(`Built public dist/ with ${totalFiles} allowlisted files.`);
}

main().catch((err) => {
  console.error('Build failed:', err.message);
  process.exit(1);
});
