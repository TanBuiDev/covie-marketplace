// Avoid shipping personas and review text in the storefront card bundle.
// After editing catalog-example-reviews.json run with --write; by default assert parity.
import assert from 'node:assert/strict';
import {readFileSync,writeFileSync} from 'node:fs';
const source=new URL('../../src/lib/catalog-example-reviews.json',import.meta.url);
const dest=new URL('../../src/lib/catalog-example-review-scores.json',import.meta.url);
const reviews=JSON.parse(readFileSync(source,'utf8'));
assert.equal(reviews.origin,'COVIE_ILLUSTRATIVE');
const scores=Object.fromEntries(Object.entries(reviews.items).filter(([,entries])=>entries.length>0).map(([id,entries])=>{
  assert.ok(entries.every(row=>Number.isInteger(row.score) && row.score>=1 && row.score<=5));
  return [id, Math.round(10*entries.reduce((sum,row)=>sum+row.score,0)/entries.length)/10];
}));
if(process.argv.includes('--write'))writeFileSync(dest,JSON.stringify(scores,null,2)+'\n');
else assert.deepEqual(JSON.parse(readFileSync(dest,'utf8')),scores);
console.log('Verified '+Object.keys(scores).length+' illustrative display-only card scores');
