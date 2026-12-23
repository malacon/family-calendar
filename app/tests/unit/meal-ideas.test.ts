import { strict as assert } from 'node:assert';
import test from 'node:test';
import { mealChoices, chooseMeal } from '../../src/domain/meal-ideas.ts';
import type { Recipe } from '../../src/domain/model.ts';

const recipe = (id: string, name: string, rating: number) =>
  ({
    id,
    name,
    rating,
    book: 'Private cookbook',
    page: '22',
    notes: 'Private note',
    directions: 'Private step',
    servings: 4,
    ingredients: ['milk'],
    minutes: 15,
    tags: ['Dinner'],
    image: null,
    scan: null,
  }) as Recipe;
test('suggestions use household preferences and only numbered saved recipes, without private notes, pages or IDs', () => {
  const saved = [
    recipe('privateKey1', 'Stew', 5),
    recipe('privateKey2', 'Soup', 3),
    recipe('privateKey3', 'Chicken tacos', 4),
  ];
  const data = mealChoices(saved, 'chicken', 6, new Set(['privateKey1']));
  assert.equal(data.rows[0].name, 'Chicken tacos');
  assert.equal(data.rows[1].name, 'Soup');
  assert.equal(chooseMeal(data, '{"choice":1}').id, 'privateKey3');
  assert.doesNotMatch(data.request, /private/i);
  assert.match(data.request, /1\. Chicken tacos/);
  const named = mealChoices(saved, 'Choose the chicken tacos with lime.', 4, new Set());
  assert.throws(() => chooseMeal(named, '{"choice":2}'));
  assert.match(data.request, /Chicken tacos/);
  assert.match(data.request, /6 servings/);
  assert.doesNotMatch(data.request, /milk/);
  for (const bad of [
    '1',
    'null',
    '{"choice":"1"}',
    '{"choice":1.5}',
    '{"choice":1,"direction":"invent"}',
    '{"choice":65}',
    '{"choice":0}',
  ])
    assert.throws(() => chooseMeal(data, bad));
});
test('a preference for specific ingredients can find a dish beyond the shortlist without exposing the rest of its ingredients', () => {
  const tacos = {
    ...recipe('target', 'Quick wraps', 3),
    ingredients: ['1 lime', '8 tortillas', 'Family secret filling'],
  };
  const choices = mealChoices(
    [...Array.from({ length: 24 }, (_, i) => recipe('r' + i, 'Spaghetti ' + i, 5)), tacos],
    'use up the lime and tortillas',
    4,
    new Set(),
  );
  assert.equal(choices.rows[0].id, tacos.id);
  assert.match(choices.request, /lime/);
  assert.match(choices.request.split('Request:')[0], /tortillas/);
  assert.doesNotMatch(choices.request, /secret|filling|milk/);
});
