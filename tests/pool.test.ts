import test from 'node:test';
import assert from 'node:assert/strict';
import { queryEndpoint } from '../src/db/connection';
test('route only serverless Supavisor requests through the transaction pool', () => {
  const url = 'postgresql://postgres.test@aws-0-example.pooler.supabase.com:5432/postgres?sslmode=require';
  assert.equal(queryEndpoint(url, true), url.replace(':5432/', ':6543/'));
  assert.equal(queryEndpoint(url, false), url);
  for (const host of ['localhost', 'db.example.org', 'pooler.supabase.com.example.org']) {
    const other = url.replace('aws-0-example.pooler.supabase.com', host);
    assert.equal(queryEndpoint(other, true), other);
  }
});
