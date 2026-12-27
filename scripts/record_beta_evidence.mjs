// Run after both distribution jobs succeed, against the actual downloaded archives.
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

const [linux, windows, output] = process.argv.slice(2);
const { TARGET_SHA: commit, GITHUB_RUN_ID: runId } = process.env;
if (!/^[a-f0-9]{40}$/i.test(commit) || !/^\d+$/.test(runId)) throw Error('Missing CI identity');
const product = JSON.parse(fs.readFileSync('plugins/vst3/product.json', 'utf8'));
const artifacts = [];
for (const [platform, dir, extensions] of [
  ['Linux-x64', linux, ['.tar.gz']],
  ['Windows-x64', windows, ['.exe', '.zip']],
]) {
  for (const ext of extensions) {
    const files = fs.readdirSync(dir).filter(name => name.endsWith(ext));
    if (files.length !== 1) throw Error('Expected one ' + ext + ' in ' + dir);
    const filename = files[0];
    const sha256 = crypto.createHash('sha256').update(fs.readFileSync(path.join(dir, filename))).digest('hex');
    artifacts.push({ platform, filename, sha256 });
  }
}
fs.writeFileSync(output, JSON.stringify({ commit, runId, product, artifacts }, null, 2) + '\n');
