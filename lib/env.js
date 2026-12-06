// Reads settings from process.env, with a tiny .env loader for local runs.
import fs from 'node:fs';
let loaded = false;
export function env(name, fallback = '') {
  if (!loaded) {
    loaded = true;
    try {
      for (const line of fs.readFileSync('.env', 'utf8').split('\n')) {
        const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
        if (m && process.env[m[1]] === undefined) process.env[m[1]] = m[2].replace(/^["']|["']$/g, '');
      }
    } catch {}
  }
  const v = process.env[name];
  return v === undefined || v === '' ? fallback : v;
}
