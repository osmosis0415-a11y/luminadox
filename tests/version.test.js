const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const root=path.join(__dirname,'..');
const read=f=>fs.readFileSync(path.join(root,f),'utf8');

test('version labels match the VERSION file',()=>{
  const version=read('VERSION').trim();
  assert.match(version,/^V\d+$/);
  assert.match(read('sw.js'),new RegExp(`lumina-docs-shell-${version.toLowerCase()}'`));
  assert.ok(read('index.html').includes(`${version} · Release guide`),'index.html footer');
  assert.ok(read('release-guide.html').includes(`<h1>${version} —`),'release-guide.html heading');
  assert.ok(read('clinical-research.html').includes(`<p>${version} · Research data`),'clinical-research.html version line');
});
