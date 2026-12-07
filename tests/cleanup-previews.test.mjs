// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Klaas Schoute

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cleanupPreviews } from '../scripts/cleanup-previews.mjs';

const repository = 'owner/repo';
const ref = { ref: 'refs/heads/pr-previews' };

test('only closed pull requests with valid stored preview directories are removed', () => {
  const calls = [];
  const removed = [];
  const entries = [
    { type: 'dir', name: 'pr-1' },
    { type: 'dir', name: 'pr-2' },
    { type: 'dir', name: 'pr-3' },
    { type: 'file', name: 'pr-4' },
    { type: 'dir', name: 'pr-../5' },
    { type: 'dir', name: 'pr-0' },
    { type: 'dir', name: 'pr-9007199254740992' },
    { type: 'dir', name: '.git' },
  ];
  const responses = [
    [ref], entries,
    { state: 'closed', merged: true },
    { state: 'open' },
    { state: 'closed', merged: false, head: { repo: { fork: true } } },
  ];
  assert.deepEqual(cleanupPreviews(repository, endpoint => {
    calls.push(endpoint);
    return responses.shift();
  }, number => removed.push(number)), [1, 3]);
  assert.deepEqual(removed, [1, 3]);
  assert.deepEqual(calls, [
    'repos/owner/repo/git/matching-refs/heads/pr-previews',
    'repos/owner/repo/contents?ref=pr-previews',
    'repos/owner/repo/pulls/1', 'repos/owner/repo/pulls/2', 'repos/owner/repo/pulls/3',
  ]);
});

test('missing previews branch does not create or remove anything', () => {
  let calls = 0;
  assert.deepEqual(cleanupPreviews(repository, () => {
    calls++;
    return [{ ref: 'refs/heads/pr-previews-backup' }];
  }, () => assert.fail('must not remove')), []);
  assert.equal(calls, 1);
});

test('API failures stop cleanup instead of assuming a pull request is closed', () => {
  let calls = 0;
  assert.throws(() => cleanupPreviews(repository, () => {
    if (++calls === 1) return [ref];
    if (calls === 2) return [{ type: 'dir', name: 'pr-1' }];
    throw new Error('API unavailable');
  }, () => assert.fail('must not remove')), /API unavailable/);
});

test('invalid repository names are rejected before invoking the API', () => {
  assert.throws(() => cleanupPreviews('../repo', () => assert.fail('must not request')), /Set REPOSITORY/);
});
