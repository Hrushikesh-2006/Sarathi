import test from 'node:test';
import assert from 'node:assert/strict';
import {createOAuthState,verifyOAuthState,googleIdentity,oauthConfig} from '../lib/google-oauth.ts';
const key='fixture-only-state-signature-key-not-for-production';
test('OAuth state binds role and PKCE verifier and rejects tampering',()=>{
 const {data,cookie,challenge}=createOAuthState('driver',key,'test-link');
 assert.equal(challenge.length,43);assert.equal(data.verifier.length,64);
 assert.deepEqual(verifyOAuthState(cookie,data.state,key),data);
 assert.equal(verifyOAuthState(cookie,'wrong',key),null);
 assert.equal(verifyOAuthState(cookie+'x',data.state,key),null);
 assert.equal(verifyOAuthState(cookie,data.state,'wrong secret'),null);
 assert.equal(verifyOAuthState(undefined,data.state,key),null);
});
test('Google identity needs verified email and stable subject',()=>{
 assert.deepEqual(googleIdentity({sub:'stable-subject',email:'USER@example.invalid',email_verified:true,name:'Test User'}),{sub:'stable-subject',email:'user@example.invalid',name:'Test User'});
 assert.equal(googleIdentity({sub:'x',email:'x@example.invalid',email_verified:false}),null);
 assert.equal(googleIdentity({email:'x@example.invalid',email_verified:true}),null);
 assert.equal(googleIdentity({sub:'x',email:'x@example.invalid',email_verified:'true'}),null);
});
