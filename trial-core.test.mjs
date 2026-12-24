/* تست منطق نسخه آزمایشی — اجرا با Node */
import { readFileSync } from 'node:fs';
const code = readFileSync(new URL('./trial-core.js', import.meta.url), 'utf8');
const T = await import('data:text/javascript;base64,' + Buffer.from(code).toString('base64'));

let pass = 0, fail = 0;
function check(name, cond) {
  cond ? pass++ : fail++;
  console.log((cond ? 'PASS' : 'FAIL') + ' | ' + name);
}

const DAY = 24 * 60 * 60 * 1000;
const start = Date.UTC(2026, 0, 10, 12, 0, 0);
const base = { v: 1, start, last: start };

check('first run at t=0 unlocked', T.evaluateTrial(base, start).locked === false);
check('still unlocked at 2d 23h', T.evaluateTrial(base, start + 3 * DAY - 3600000).locked === false);
check('remaining counts down correctly', T.evaluateTrial(base, start + DAY).remaining === 2 * DAY);
check('locked at exactly 3 days', T.evaluateTrial(base, start + 3 * DAY).locked === true);
check('locked reason expired', T.evaluateTrial(base, start + 3 * DAY).reason === 'expired');
check('locked after 3 days + 1ms', T.evaluateTrial({ ...base, last: start + 2 * DAY }, start + 3 * DAY + 1).locked === true);

const lastDay2 = { v: 1, start, last: start + 2 * DAY };
check('normal forward time unlocked', T.evaluateTrial(lastDay2, start + 2 * DAY + 60000).locked === false);
check('clock rolled back 11min locks', T.evaluateTrial(lastDay2, start + 2 * DAY - 11 * 60000).locked === true);
check('clock rollback reason', T.evaluateTrial(lastDay2, start + 2 * DAY - 11 * 60000).reason === 'clock');
check('small timezone jitter under 10min allowed', T.evaluateTrial(lastDay2, start + 2 * DAY - 5 * 60000).locked === false);

const parsed = T.parseRecord(T.serializeRecord(base));
check('serialize/parse roundtrip', parsed && parsed.start === start && parsed.last === start);
check('reject invalid record', T.parseRecord('{"start":"x"}') === null);
check('reject last before start', T.parseRecord(JSON.stringify({ start, last: start - 1 })) === null);

const merged = T.mergeRecords([{ v: 1, start: start + 5000, last: start + 5000 }, { v: 1, start, last: start + DAY }, null]);
check('merge keeps earliest start', merged.start === start);
check('merge keeps latest last', merged.last === start + DAY);
check('merge with nothing returns null', T.mergeRecords([null, null]) === null);

check('formatRemaining days', T.formatRemaining(2 * DAY + 3 * 3600000).includes('روز'));
check('formatRemaining zero', T.formatRemaining(0) === 'تمام شد');
check('formatExpiryDate returns text', typeof T.formatExpiryDate(start + 3 * DAY) === 'string');

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
