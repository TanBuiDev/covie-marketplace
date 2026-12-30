import assert from 'node:assert/strict';
import test from 'node:test';
import {createNotificationQueue,notificationDuration,MAX_VISIBLE_NOTIFICATIONS} from '../../src/lib/notification-policy.ts';
const tick=()=>new Promise(resolve=>queueMicrotask(resolve));

test('short successes; longer errors and explicit actions',()=>{
  assert.equal(notificationDuration('success',false),2500);
  assert.equal(notificationDuration('info',false),4500);
  assert.equal(notificationDuration('error',false),7500);
  assert.equal(notificationDuration('warning',false),7500);
  for(const kind of ['success','error','warning','info'])assert.equal(notificationDuration(kind,true),12000);
});
test('strict visible cap and distinct errors are delivered before passive backlog',async()=>{
  const delivered=[];
  const q=createNotificationQueue((entry,done)=>delivered.push({entry,done}));
  q.notify('success','A');q.notify('success','B');q.notify('success','C');
  q.notify('error','First error');q.notify('error','Second error');
  assert.deepEqual(q.counts(),{active:0,pending:5});
  q.setReady(true);
  assert.equal(q.counts().active,MAX_VISIBLE_NOTIFICATIONS);
  // Queued high-priority errors both become visible; no invisible countdown.
  assert.deepEqual(delivered.map(x=>x.entry.message),['First error','Second error']);
  delivered[0].done();await tick();
  assert.equal(delivered.at(-1).entry.message,'A');
  delivered[1].done();await tick();assert.equal(delivered.at(-1).entry.message,'B');
  delivered[2].done();await tick();assert.equal(delivered.at(-1).entry.message,'C');
  assert.equal(q.counts().active,2);
});
test('embedded modal rail presents new messages one at a time without discarding queued errors',async()=>{
 const delivered=[];const q=createNotificationQueue((entry,done)=>delivered.push({entry,done}));
 q.setEmbedded(true);q.setReady(true);q.notify('error','First');q.notify('error','Second');q.notify('success','Done');
 assert.deepEqual(q.counts(),{active:1,pending:2});delivered[0].done();await tick();assert.equal(delivered.at(-1).entry.message,'Second');
 q.setEmbedded(false);assert.equal(delivered.at(-1).entry.message,'Done');assert.equal(q.counts().active,2);
});
test('rapid identical passive events dedup, later events and distinct messages survive',async()=>{
  const delivered=[];let now=0;
  const q=createNotificationQueue((entry,done)=>delivered.push({entry,done}),()=>now);
  q.setReady(true);
  const first=q.notify('success','Saved',{description:'A'});
  now+=100;
  assert.equal(q.notify('success','Saved',{description:'A'}),first);
  assert.notEqual(q.notify('success','Saved',{description:'B'}),first);
  assert.notEqual(q.notify('error','Saved',{description:'A'}),first);
  now+=1600;assert.notEqual(q.notify('success','Saved',{description:'A'}),first);
  assert.equal(delivered.length,2);assert.equal(q.counts().pending,2);
  delivered[0].done();await tick();assert.equal(delivered.at(-1).entry.kind,'error');
});
test('distinct actionable callbacks never collapse; explicit ID updates only affect that entry',async()=>{
  const delivered=[];const q=createNotificationQueue((entry,done)=>delivered.push({entry,done}));
  q.setReady(true);
  const a=q.notify('info','Sign in',{action:{label:'Login',onClick(){}}});
  const b=q.notify('info','Sign in',{action:{label:'Login',onClick(){}}});
  assert.notEqual(a,b);
  const id=q.notify('success','Original',{id:'update'});
  q.notify('error','Updated',{id});
  delivered[0].done();await tick();
  assert.equal(delivered.at(-1).entry.message,'Updated');
  assert.equal(q.counts().active,2);
  q.cancel(b);await tick();assert.equal(q.counts().active,1);
});
