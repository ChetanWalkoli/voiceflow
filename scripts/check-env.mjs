#!/usr/bin/env node
/**
 * Environment verification helper for Voiceflow AI.
 * Checks required Node.js and pnpm versions on developer machines.
 */
import { execSync } from 'node:child_process';

const MIN_NODE_MAJOR = 20;
const MIN_PNPM_MAJOR = 9;

const nodeVersion = process.versions.node;
const nodeMajor = Number.parseInt(nodeVersion.split('.')[0] ?? '0', 10);

if (nodeMajor < MIN_NODE_MAJOR) {
  console.error(
    `[env-check] Node.js >= ${MIN_NODE_MAJOR}.x required, found v${nodeVersion}.`,
  );
  process.exit(1);
}

let pnpmVersion = 'not found';
try {
  pnpmVersion = execSync('pnpm --version', { encoding: 'utf8' }).trim();
} catch {
  console.error('[env-check] pnpm is not installed or not on PATH.');
  process.exit(1);
}

const pnpmMajor = Number.parseInt(pnpmVersion.split('.')[0] ?? '0', 10);
if (pnpmMajor < MIN_PNPM_MAJOR) {
  console.error(
    `[env-check] pnpm >= ${MIN_PNPM_MAJOR}.x required, found v${pnpmVersion}.`,
  );
  process.exit(1);
}

console.log(`[env-check] OK — Node.js v${nodeVersion}, pnpm v${pnpmVersion}`);
