import test from 'node:test';
import assert from 'node:assert/strict';
import { reviewablePage } from '../../src/domain/interpretation.ts';
import { recipeText } from '../../src/domain/cookbooks.ts';

test('interpret a handwritten card without rewriting, rounding or filling in uncertain quantities', () => {
  const raw =
    'Orange cake\n1 cup sugar\n1/2 " butter?\nJuice of one orange\n1 [?] soda\n(Bake in a cake tin)\n400° for 40 min?';
  const draft = reviewablePage(raw);
  assert.equal(draft.replace('Ingredients\n', '').replace('Directions\n', ''), raw);
  const parsed = recipeText(draft);
  assert.equal(parsed.name, 'Orange cake');
  assert.deepEqual(parsed.ingredients, [
    '1 cup sugar',
    '1/2 " butter?',
    'Juice of one orange',
    '1 [?] soda',
  ]);
  assert.equal(parsed.servings, undefined);
  assert.equal(parsed.directions, '(Bake in a cake tin)\n400° for 40 min?');
});

test('a continuation or unclear card keeps all lines for the cook and an empty or oversized reply fails', () => {
  for (const text of [
    'Stir. Then chill.',
    'Almonds\nFruit\nFlour',
    'Gingerbread\nIngredients\n1 tbsp molasses\nDirections\nStir.',
    '1 cup flour\n2 eggs\nBake for 45 minutes.',
  ]) {
    assert.equal(reviewablePage(text), text);
  }
  for (const invalid of ['', 'x'.repeat(24001), 'A\0B', '   '])
    assert.throws(() => reviewablePage(invalid));
});
