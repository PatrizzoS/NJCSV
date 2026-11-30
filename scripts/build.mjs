import { mkdir, cp, readFile, readdir, rm } from 'node:fs/promises';
import { execFileSync } from 'node:child_process';
import path from 'node:path';
const root=path.resolve(import.meta.dirname,'..');
for (const f of ['main.js','set-fact.js','analytics.js','theme.js','glossary.js','format.js','facts.js','annotations.js','county-layout.js','numbers.js','county-layout.js','charts/line.js','sections/big-picture.js','sections/snap.js','charts/rows.js','sections/cash.js','charts/tiles.js','sections/counties.js','sections/forecast.js','sections/explore.js','sections/sources.js','motion.js']) execFileSync(process.execPath,['--check',path.join(root,'public',f)]);
for (const f of ['programs.json','models.json','counties.json','census.json','census-state.json','census-history.json','county-models.json']) JSON.parse(await readFile(path.join(root,'public','data',f),'utf8'));
// Start clean so modules removed from public/ do not linger in dist/.
await rm(path.join(root,'dist'),{recursive:true,force:true});
await mkdir(path.join(root,'dist'),{recursive:true});
await cp(path.join(root,'public'),path.join(root,'dist'),{recursive:true});
console.log('NJCSV static build ready in dist/');
