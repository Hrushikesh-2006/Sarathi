// Targeted guard for tracked source/config. Never print matching values.
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { basename } from 'node:path';
import { pathToFileURL } from 'node:url';

const rules = [
  ['Google API key', /AIza[0-9A-Za-z_-]{35}(?![0-9A-Za-z_-])/],
  ['Google OAuth client secret', /GOCSPX-[0-9A-Za-z_-]{20,}/],
  ['MongoDB credentials', /mongodb(?:\+srv)?:\/\/[^\s:/@]+:[^\s/@]+@/i],
  ['Private key', /-----BEGIN (?:[A-Z]+ )?PRIVATE KEY-----/],
];

export function checkFile(path, content) {
  const filename = basename(path);
  const findings = [];
  if ((filename === '.env' || filename.startsWith('.env.')) && filename !== '.env.example') {
    findings.push('Private environment file');
  }
  if (/^client_secret.*\.json$/i.test(filename)) findings.push('OAuth credentials download');
  if (content.includes(0)) return findings; // binary file
  const source = content.toString('utf8');
  for (const [name, pattern] of rules) if (pattern.test(source)) findings.push(name);
  return findings;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const paths = execFileSync('git', ['ls-files', '-z'], { maxBuffer: 64 * 1024 * 1024 })
    .toString('utf8').split('\0').filter(Boolean);
  let count = 0;
  for (const path of paths) {
    // Read the index, not the working copy: also works as a pre-commit check.
    const content = execFileSync('git', ['show', ':' + path], { maxBuffer: 64 * 1024 * 1024 });
    for (const finding of checkFile(path, content)) {
      console.error(`Potential secret: ${finding} in ${path}`);
      count++;
    }
  }
  if (count) process.exitCode = 1;
  else console.log(`Secret guard: checked ${paths.length} tracked files (no matching secret patterns).`);
}
