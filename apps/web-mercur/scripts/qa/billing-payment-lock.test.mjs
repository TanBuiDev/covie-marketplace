import test from 'node:test';
import assert from 'node:assert/strict';
import { PAYMENT_LOCK_KEY as key, lockSnapshot, lockPatch, canCreatePayment, paymentCreationLabel } from '../../src/lib/billing-payment-lock.ts';

test('new payments require explicit unlock, provider readiness and server availability', () => {
  for (const paymentLocked of [true, false, undefined])
    for (const paymentEnabled of [true, false, undefined])
      for (const paymentProviderReady of [true, false, undefined])
        assert.equal(canCreatePayment({ paymentLocked, paymentEnabled, paymentProviderReady }),
          paymentLocked === false && paymentEnabled === true && paymentProviderReady === true);
  assert.match(paymentCreationLabel({paymentLocked: true}), /Đang khóa/);
  assert.match(paymentCreationLabel({paymentLocked: false, paymentProviderReady: false}), /chưa sẵn sàng/);
  assert.match(paymentCreationLabel(null), /Chưa xác minh/);
});

test('compiled default (Jackson omits nulls) is the only unversioned edit', () => {
  const initial = { key, effectiveValue: true, persistedOverrides: [] };
  assert.deepEqual(lockSnapshot(initial), { locked: true, version: null });
  assert.deepEqual(lockPatch(lockSnapshot(initial), '  Bảo trì  '), {
    method: 'PATCH', headers: undefined, body: {scopeType: 'GLOBAL', value: false, reason: 'Bảo trì'}
  });
  for (const invalid of [{ ...initial, effectiveValue:false }, { ...initial, persistedOverrides:[{}] },
    {effectiveValue:true}, { ...initial, key:'billing.enforcement_enabled' }]) assert.equal(lockSnapshot(invalid), null);
});

test('version zero and later use exact backend ETag, failures do not guess a version', () => {
  for (const version of [0, 17]) {
    const src = { scopeType:'GLOBAL', value:false, version };
    const state = lockSnapshot({ key, effectiveValue:false, effectiveSource:src, persistedOverrides:[src] });
    assert.deepEqual(state, {locked:false, version});
    assert.deepEqual(lockPatch(state, 'Khóa nhận thanh toán'), {
      method:'PATCH', headers:{'If-Match':'"v'+version+'"'}, body:{scopeType:'GLOBAL',value:true,reason:'Khóa nhận thanh toán'}
    });
    for (const reason of [' ', ' AB ', 'x'.repeat(501)]) assert.equal(lockPatch(state, reason), null);
    for (const bad of [{...src,version:-1},{...src,version:1.5},{...src,scopeType:'MERCHANT'},
      {...src,scopeId:'not-global'},{...src,value:true},{}])
      assert.equal(lockSnapshot({key,effectiveValue:false,effectiveSource:bad,persistedOverrides:[bad]}), null);
  }
});
