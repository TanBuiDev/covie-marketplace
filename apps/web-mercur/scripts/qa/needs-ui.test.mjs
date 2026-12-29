
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {deriveNeedText,optionalBudget,optionalWhole,needStatus,isOpen,quoteActionable,needKind,referenceImagePath,needError} from '../../src/lib/need-ui.ts';
const future=new Date(Date.now()+60000).toISOString();
const n={id:'need-a',title:'Fixture',type:'PRODUCT',categoryId:'cat',status:'ACTIVE',expiresAt:future,moderationStatus:'APPROVED'};
test('natural input creates bounded title/query and retains exact full description',()=>{
 const raw='Cần tìm linh kiện phù hợp 😀 '.repeat(100).trim();
 const value=deriveNeedText(raw);
 assert.ok(value.title.length<=220);assert.ok(value.queryText.length<=500);assert.equal(value.description,raw);
 assert.throws(()=>deriveNeedText('   '));assert.throws(()=>deriveNeedText('a'.repeat(4001)));
});
test('optional quantities/budget preserve zero and reject invalid values',()=>{
 assert.deepEqual(optionalBudget('',''),{budgetMinVnd:undefined,budgetMaxVnd:undefined});
 assert.deepEqual(optionalBudget('0','15000000'),{budgetMinVnd:0,budgetMaxVnd:15000000});
 for(const raw of ['-1','1.5','1e3','9007199254740992'])assert.throws(()=>optionalWhole(raw,'Test'));
 assert.throws(()=>optionalWhole('0','Số lượng',1));assert.throws(()=>optionalBudget('100','10'));
});
test('localized states prioritize moderation and expiration',()=>{
 assert.equal(needStatus(n).label,'Đang nhận báo giá');
 assert.equal(needStatus({...n,moderationStatus:'PENDING'}).label,'Chờ duyệt');
 assert.equal(needStatus({...n,status:'FULFILLED'}).label,'Đã chuyển thành giao dịch');
 assert.equal(isOpen({...n,moderationStatus:'HIDDEN'}),false);
 assert.equal(isOpen({...n,expiresAt:'2020-01-01'}),false);
 assert.equal(needKind({...n,listingKind:'RESALE'}),'RESALE');
});
test('checkout only for live need + active quote + actionable available priced item',()=>{
 const q={status:'ACTIVE'},i={available:true,actionable:true,currentPrice:{amount:15000,currency:'VND'}};
 assert.equal(quoteActionable(n,q,i),true);
 for(const inactive of [{...n,status:'CANCELLED'},{...n,status:'EXPIRED'},{...n,moderationStatus:'PENDING'}])assert.equal(quoteActionable(inactive,q,i),false);
 assert.equal(quoteActionable(n,{status:'WITHDRAWN'},i),false);
 for(const bad of [{...i,available:false},{...i,actionable:false},{...i,currentPrice:undefined},{...i,currentPrice:{amount:0,currency:'USD'}}])assert.equal(quoteActionable(n,q,bad),false);
});
test('image reference URLs are private owner or exact matched branch routes',()=>{
 assert.equal(referenceImagePath('need-a',0),'/api/v1/me/need-requests/need-a/images/0');
 assert.equal(referenceImagePath('need-a',2,'shop-a','branch-b'),'/api/v1/merchants/shop-a/need-requests/need-a/images/2?locationId=branch-b');
});

test('known domain errors are localized; unknown failure is not reported as success',()=>{
 assert.match(needError({status:503,data:{error:{code:'NEED_ENHANCED_WRITES_DISABLED'}}},'Không gửi được'),/tạm dừng/i);
 assert.equal(needError({status:500,data:null},'Không gửi được'),'Không gửi được');
});