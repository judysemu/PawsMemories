import test from 'node:test';
import assert from 'node:assert/strict';
import sharp from 'sharp';
import {prepareManualViews,resolveReferenceManifestViewKinds} from '../server/reference-sessions/service.ts';
import {StartAttemptSchema} from '../server/reference-sessions/schemas.ts';
import {randomUUID} from 'node:crypto';
const photo=background=>sharp({create:{height:320,width:320,channels:3,background}}).png().toBuffer();
const data=async color=>'data:image/png;base64,'+(await photo(color)).toString('base64');
test('Manual view assembly preserves all four angles and uses no Tripo request',async()=>{
 const views={left:await data('red'),right:await data('blue'),rear:await data('yellow')};
 const req={sessionUuid:randomUUID(),idempotencyKey:randomUUID(),manualViews:views};
 assert(StartAttemptSchema.safeParse(req).success);
 const gen=await prepareManualViews(await photo('green'),views);
 assert.equal(gen.provider,'manual');
 assert.deepEqual(resolveReferenceManifestViewKinds(gen.views.map(v=>v.viewKind),gen.provider),['front','left','right','rear']);
 for(const [i,v] of gen.views.entries()){
  assert.equal(v.isSynthesized,false);
  const rgb=await sharp(v.imageBuffer).resize(1,1).raw().toBuffer();
  assert.deepEqual([...rgb],[[0,128,0],[255,0,0],[0,0,255],[255,255,0]][i]);
 }
 delete views.left;
 assert(!StartAttemptSchema.safeParse(req).success);
 await assert.rejects(prepareManualViews(await photo('green'),{...views,left:'data:image/png;base64,YmFk'}));
});
