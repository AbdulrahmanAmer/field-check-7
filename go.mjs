import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { spawn, spawnSync } from 'node:child_process';
const key = (salt) => crypto.scryptSync(process.env.K, salt, 32, { N: 1 << 15, r: 8, p: 1, maxmem: 1 << 27 });
export const seal = (data) => { const salt = crypto.randomBytes(16), iv = crypto.randomBytes(12), c = crypto.createCipheriv('aes-256-gcm', key(salt), iv), a = Buffer.concat([c.update(data), c.final()]); return Buffer.concat([salt, iv, c.getAuthTag(), a]); };
export const open = (b) => { const d = crypto.createDecipheriv('aes-256-gcm', key(b.subarray(0, 16)), b.subarray(16, 28)); d.setAuthTag(b.subarray(28, 44)); return Buffer.concat([d.update(b.subarray(44)), d.final()]); };
if (/^\d+$/.test(process.argv[2] || '')) {
  const n = process.argv[2], w = path.resolve('..', 'w'), r = path.join(w, 'r');
  fs.mkdirSync(r, { recursive: true });
  try {
    fs.writeFileSync(path.join(w, 'b.tgz'), open(fs.readFileSync('box.bin')));
    if (spawnSync('tar', ['-xzf', 'b.tgz'], { cwd: w, stdio: 'ignore', timeout: 300000 }).status) throw 0;
    const env = { ...process.env }; delete env.K;
    const out = fs.createWriteStream(path.join(r, 'all.txt'));
    const code = await new Promise((ok) => {
      const p = spawn(process.execPath, [path.join(w, 'run.mjs'), n, r], { cwd: w, env, detached: true });
      p.stdout.on('data', (d) => out.write(d));
      p.stderr.on('data', (d) => out.write(d));
      const t = setTimeout(() => { try { process.kill(-p.pid, 'SIGKILL'); } catch { ok(1); } }, 50 * 60000);
      p.on('exit', (c) => { clearTimeout(t); ok(c ?? 1); });
    });
    await new Promise((ok) => out.end(ok));
    console.log('ended ' + (code ? 1 : 0));
  } catch { console.log('stopped'); }
  spawnSync('tar', ['-czf', '../r.tgz', '.'], { cwd: r, stdio: 'ignore', timeout: 300000 });
  fs.writeFileSync('out.bin', seal(fs.readFileSync(path.join(w, 'r.tgz'))));
  process.exit(0);
}
