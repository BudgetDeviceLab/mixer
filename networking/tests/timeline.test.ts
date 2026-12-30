import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Timeline } from '../client/timeline.ts';

test('shows the past by a fixed delay, trusting the quickest messages', () => {
  const timeline = new Timeline(120);
  timeline.push({ t: 5000 }, 1000); // The laptop's clock is 4000 ahead...
  assert.equal(timeline.renderTime(1000), 4880);
  timeline.push({ t: 5100 }, 1050); // ...or 4050, as this one came sooner.
  assert.equal(timeline.renderTime(1050), 4980);
  timeline.push({ t: 5150 }, 1300); // A late one hardly matters.
  assert.ok(Math.abs(timeline.renderTime(1300) - 5228) < 1);
});

test('events wait for their moment, and are forgotten on reconnecting', () => {
  const timeline = new Timeline(100);
  const ran: string[] = [];
  timeline.schedule(200, () => ran.push('first'));
  timeline.schedule(300, () => ran.push('second'));
  timeline.runDueEvents(199);
  assert.deepEqual(ran, []);
  timeline.runDueEvents(250);
  assert.deepEqual(ran, ['first']);
  timeline.reset();
  timeline.runDueEvents(1000);
  assert.deepEqual(ran, ['first']);
});
