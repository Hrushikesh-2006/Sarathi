import test from 'node:test';
import assert from 'node:assert/strict';
import {createOtp,verifyOtp} from '../lib/otp-store.ts';
test('OTP is six digits and single use',()=>{const code=createOtp('test1');assert.match(code,/^\d{6}$/);assert.equal(verifyOtp('test1',code).ok,true);assert.equal(verifyOtp('test1',code).ok,false)});
test('five wrong attempts invalidate OTP',()=>{const code=createOtp('test2');for(let i=0;i<5;i++)assert.equal(verifyOtp('test2','wrong').ok,false);assert.equal(verifyOtp('test2',code).ok,false)});
