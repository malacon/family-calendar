import { test } from 'node:test';
import assert from 'node:assert/strict';
import { displayLabel, titleMatcher } from '../../src/domain/event-people.ts';
import { blankCalendar } from '../../src/domain/seed.ts';

test('a child named in an appointment replaces the calendar default', () => {
  const { members } = blankCalendar('Example', ['Christina', 'Claire']);
  const [parent, child] = members;
  parent.aliases = ['Mom'];
  const match = titleMatcher(members);
  for (const title of ['Dentist appointment Claire', 'CLAIRE’s dentist', 'Dentist · Cláire']) {
    assert.deepEqual(match(title, parent.id).people, [child.id]);
  }
  assert.deepEqual(match('Dentist appointment', parent.id).people, [parent.id]);
  assert.deepEqual(match('Mom & Claire, Claire checkup', parent.id).people, [parent.id, child.id]);
});

test('a close spelling must have a unique match and respect word boundaries', () => {
  const { members } = blankCalendar('Example', ['Christina', 'Claire', 'Mariana', 'Marisa', 'Joan']);
  const [parent, child] = members;
  const match = titleMatcher(members);
  for (const title of ['Dr. Clarie', 'Pick up Clare', 'Claira lesson', 'Clairee practice']) {
    const result = match(title, parent.id);
    assert.equal(result.reason, 'similar', title);
    assert.deepEqual(result.people, [child.id], title);
  }
  for (const title of ['Marina', 'Clairemont', 'Jo', 'Johan', 'Blaire', 'Clareton']) {
    assert.equal(match(title, parent.id).reason, 'default', title);
    assert.deepEqual(match(title).people, [], title);
  }
});

test('a full name can resolve a shared first name without adding a second person', () => {
  const { members } = blankCalendar('Example', ['Sam Lee', 'Sam Jones', 'Lee']);
  const [first, second] = members;
  first.aliases = ['Sammy', 'Big Sam'];
  second.aliases = ['Sammy'];
  const match = titleMatcher(members);
  assert.deepEqual(match('Sam or Sammy').people, []);
  assert.deepEqual(match('For Sam Lee').people, [first.id]);
  const pair = match('Big Sam and Sam Jones with Big Sam');
  assert.deepEqual(pair.people, [first.id, second.id]);
  assert.equal(displayLabel(members, pair.people), 'Sam Lee & Sam Jones');
});

test('choosing Everyone is distinct from restoring automatic matching', () => {
  const { members } = blankCalendar('Example', ['Christina', 'Claire']);
  const [parent, child] = members;
  const match = titleMatcher(members);
  const all = match('Claire pickup', parent.id, []);
  assert.deepEqual(all.automatic, [child.id]);
  assert.equal(all.reason, 'chosen');
  assert.equal(displayLabel(members, all.people), 'Everyone');
  assert.deepEqual(match('Claire pickup', parent.id, [parent.id]).people, [parent.id]);
  assert.deepEqual(match('Claire pickup', parent.id).people, [child.id]);
  assert.deepEqual(match('Claire pickup', parent.id, ['former-member']).people, [child.id]);
  assert.deepEqual(match('Pickup', 'former-member').people, []);
});
