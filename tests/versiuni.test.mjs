// scripts/versiuni.mjs pe un site de probă
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { versiuni, creste } from '../scripts/versiuni.mjs';

const U = 'https://talantul-in-negot.github.io/shared/';
function site() {
  const r = fs.mkdtempSync(path.join(os.tmpdir(), 'versiuni-'));
  const scrie = (f, t) => { fs.mkdirSync(path.dirname(path.join(r, f)), { recursive: true }); fs.writeFileSync(path.join(r, f), t); };
  scrie('shared/lectii.v1.js', `/* exemplu: <script src="${U}lectii.v1.js?v=1"> */\nconst EX = '${U}exercitii.v1.js?v=8';\n`);
  scrie('ro/index.html', `<script src="${U}exercitii.v1.js?v=12"></script>\r\n<script src="fun.js?v=3"></script>\r\n`);
  scrie('romana/index.html', `<script src="${U}lectii.v1.js?v=15"></script>\r\n`);
  scrie('citim-impreuna/index.html', `<script src="${U}exercitii.v1.js?v=2"></script>`);
  return { r, citeste: f => fs.readFileSync(path.join(r, f), 'utf8'), sterge: () => fs.rmSync(r, { recursive: true, force: true }) };
}

test('arată diferențele, fără comentarii, fișiere proprii și citim-impreuna', () => {
  const s = site();
  assert.deepEqual(versiuni(s.r), { 'exercitii.v1.js': { 12: ['ro/index.html'], 8: ['shared/lectii.v1.js'] }, 'lectii.v1.js': { 15: ['romana/index.html'] } });
  s.sterge();
});

test('creșterea aliniază peste tot și crește și fișierul comun care se schimbă', () => {
  const s = site();
  assert.deepEqual(creste(s.r, ['exercitii.v1.js', 'README.md']), { 'exercitii.v1.js': 13, 'lectii.v1.js': 16 });
  assert.match(s.citeste('ro/index.html'), /exercitii\.v1\.js\?v=13"><\/script>\r\n<script src="fun\.js\?v=3"/);
  assert.match(s.citeste('shared/lectii.v1.js'), /lectii\.v1\.js\?v=1">[\s\S]*exercitii\.v1\.js\?v=13/);
  assert.match(s.citeste('romana/index.html'), /lectii\.v1\.js\?v=16/);
  assert.match(s.citeste('citim-impreuna/index.html'), /\?v=2"/);
  s.sterge();
});
