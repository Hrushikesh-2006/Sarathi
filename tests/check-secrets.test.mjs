import { test } from 'node:test';
import assert from 'node:assert/strict';
import { checkFile } from '../scripts/check-secrets.mjs';

const scan = (path, value) => checkFile(path, Buffer.from(value));
test('secret guard recognizes credential patterns without embedding real keys', () => {
  assert.deepEqual(scan('source.ts', 'AIza' + 'x'.repeat(35)), ['Google API key']);
  assert.deepEqual(scan('source.ts', 'GOC' + 'SPX-' + 'x'.repeat(24)), ['Google OAuth client secret']);
  assert.deepEqual(scan('source.ts', 'mongodb+srv:' + '//user:password' + '@example.com'), ['MongoDB credentials']);
  assert.deepEqual(scan('key.txt', '-----BEGIN ' + 'PRIVATE KEY-----'), ['Private key']);
});
test('secret guard flags credential files but permits safe examples', () => {
  assert.deepEqual(scan('.env.local', ''), ['Private environment file']);
  assert.deepEqual(scan('client_secret_test.json', '{}'), ['OAuth credentials download']);
  assert.deepEqual(scan('.env.example', 'GOOGLE_OAUTH_CLIENT_SECRET=\nMONGODB_URI=mongodb://localhost:27017'), []);
});
