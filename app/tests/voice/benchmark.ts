import { spawn, spawnSync } from 'node:child_process';
import { createInterface } from 'node:readline';
import { once } from 'node:events';
import path from 'node:path';
import { access, mkdir, writeFile } from 'node:fs/promises';
import { strict as assert } from 'node:assert';
import { parseSpeech, confirmed } from '../../src/domain/voice.ts';
import { blankCalendar } from '../../src/domain/seed.ts';
import { propose } from '../../src/domain/voice.ts';
const folder = '.cache/offline-tools/whisper-v1.9.2';
for (const file of ['whisper-cli.exe', 'ggml-tiny.en.bin', 'ggml-base.en.bin', 'ggml-small.en.bin']) {
  await access(path.join(folder, file)).catch(() => {
    throw Error('Missing ' + file + '. Run scripts/setup-offline.ps1 -Pack Benchmark -TestTools first.');
  });
}
const build = '.cache/voice-measure';
await mkdir(build, { recursive: true });
const exe = path.resolve(build, 'Benchmark.exe');
const compiler = path.join(process.env.WINDIR!, 'Microsoft.NET/Framework64/v4.0.30319/csc.exe');
const compilation = spawnSync(
  compiler,
  [
    '/nologo',
    '/target:exe',
    '/platform:x64',
    '/optimize+',
    '/define:TEST_BUILD',
    '/out:' + exe,
    ...[
      'windows/ChildLifetime.cs',
      'windows/OfflineTools.cs',
      'windows/SpeechAudio.cs',
      'windows/SpeechDecoder.cs',
      'tests/voice/Benchmark.cs',
    ].map((f) => path.resolve(f)),
  ],
  { windowsHide: true, encoding: 'utf8' },
);
if (compilation.status !== 0) throw Error(compilation.stdout + compilation.stderr);
const child = spawn(exe, [path.resolve(folder)], {
  windowsHide: true,
  stdio: ['ignore', 'pipe', 'inherit'],
});
const exited = once(child, 'exit');
const lines = createInterface({ input: child.stdout, crlfDelay: Infinity });
const day = '2026-12-23';
const d = blankCalendar('Sample', ['Lee']);
d.chores.push({
  id: 'fish',
  title: 'Feed the fish',
  start: day,
  personId: d.members[0].id,
  pinned: false,
  repeat: 'daily',
  doneOn: null,
});
function outcome(clip: string, reply: string) {
  const input = parseSpeech(reply);
  const plan = propose(d, day, input);
  switch (clip) {
    case 'tomorrow':
      return plan.kind === 'calendar' && plan.day === '2026-12-24' && plan.mode === 'Agenda';
    case 'week':
      return plan.kind === 'calendar' && plan.mode === 'Week';
    case 'dinner':
      return plan.kind === 'answer' && /dinner/i.test(plan.text);
    case 'chores':
      return plan.kind === 'answer' && /fish/i.test(plan.text);
    case 'add':
    case 'put':
      return plan.kind === 'purchase' && plan.name === 'Milk';
    case 'finish':
      return plan.kind === 'chore' && plan.id === 'fish';
    case 'yes':
      return confirmed(reply);
    case 'cancel':
      return !confirmed(reply) && /^cancel[.!?]*$/i.test(reply);
    case 'other':
    case 'quiet':
      return input.kind === 'unknown' && !confirmed(reply);
    default:
      throw Error('Unknown fixture');
  }
}
const records = [];
for await (const line of lines) {
  const [model, pass, clip, decode, tail, peak, raw] = line.split('|');
  const correct = outcome(clip, Buffer.from(raw, 'base64').toString('utf8'));
  records.push({
    model,
    pass: Number(pass),
    clip,
    decodeMs: Number(decode),
    tailMs: Number(tail),
    elapsedMs: Number(decode) + Number(tail),
    peakMiB: Math.round(Number(peak) / 1048576),
    correct,
  });
}
assert.equal((await exited)[0], 0);
assert.equal(records.length, 66);
const report = [];
for (const model of ['tiny', 'base', 'small']) {
  const rows = records.filter((v) => v.model === model);
  const errors = rows.filter((v) => !v.correct);
  const voiced = rows.filter((v) => v.clip !== 'quiet');
  const warm = voiced
    .filter((v) => v.pass === 1)
    .map((v) => v.elapsedMs)
    .sort((a, b) => a - b);
  report.push({
    model,
    correct: rows.length - errors.length,
    total: rows.length,
    misses: errors.map((v) => v.clip),
    falseActivation: errors.filter((v) => ['quiet', 'other'].includes(v.clip)).length,
    peakMiB: Math.max(...voiced.map((v) => v.peakMiB)),
    firstMs: voiced[0].elapsedMs,
    warmMedianMs: (warm[4] + warm[5]) / 2,
    warmMaxMs: warm.at(-1),
  });
}
console.log(JSON.stringify(report));
await writeFile(path.join(build, 'measurements.json'), JSON.stringify({ report, records }, null, 2));
assert.equal(report[1].correct, 22, 'Unexpected base.en action. Review the failed clip labels.');
