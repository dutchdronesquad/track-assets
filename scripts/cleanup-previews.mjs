// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Klaas Schoute

import { execFileSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { branch } from './preview-comment.mjs';

function api(endpoint) {
  return JSON.parse(execFileSync('gh', ['api', endpoint], { encoding: 'utf8' }));
}

function removePreview(number) {
  execFileSync(process.execPath, [fileURLToPath(new URL('./preview-comment.mjs', import.meta.url)), 'remove', String(number)], { stdio: 'inherit' });
}

// Check each stored preview against GitHub rather than relying on a limited list of open PRs.
export function cleanupPreviews(repository, request = api, remove = removePreview) {
  if (!/^[A-Za-z0-9][\w.-]*\/[A-Za-z0-9_][\w.-]*$/.test(repository ?? '')) throw new Error('Set REPOSITORY to owner/name.');
  const refs = request(`repos/${repository}/git/matching-refs/heads/${branch}`);
  if (!refs.some(ref => ref.ref === `refs/heads/${branch}`)) return [];
  const entries = request(`repos/${repository}/contents?ref=${branch}`);
  const removed = [];
  for (const entry of entries) {
    const match = /^pr-([1-9]\d*)$/.exec(entry.name);
    if (entry.type !== 'dir' || !match || !Number.isSafeInteger(Number(match[1]))) continue;
    const number = Number(match[1]);
    const pr = request(`repos/${repository}/pulls/${number}`);
    if (pr.state !== 'closed') continue;
    remove(number);
    removed.push(number);
  }
  return removed;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    console.log(`Removed previews for ${cleanupPreviews(process.env.REPOSITORY).length} closed pull requests.`);
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
