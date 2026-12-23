import test from 'node:test';
import assert from 'node:assert/strict';
import { applyPage, recipeText, uncertainAmounts } from '../../src/domain/cookbooks.ts';

test('reviewed cookbook text keeps headnotes and instructions while separating clear servings and bulleted ingredients', () => {
  const text = [
    'Winter soup',
    'My aunt’s Sunday favorite',
    'Yield: 4 servings',
    'INGREDIENTS :',
    '• ½ cup milk',
    '- 2 carrots',
    '• 1–2 cloves garlic',
    'METHOD',
    'Heat to 350°F.',
    'Fold in the milk.',
    'Chill for 2 hours.',
  ].join('\n');
  assert.deepEqual(recipeText(text), {
    name: 'Winter soup',
    servings: 4,
    ingredients: ['½ cup milk', '2 carrots', '1–2 cloves garlic'],
    directions: 'My aunt’s Sunday favorite\nHeat to 350°F.\nFold in the milk.\nChill for 2 hours.',
  });
});

test('a corrected second page appends only its lines while a replacement can update the title and yield', () => {
  const prior = { name: 'Soup', servings: 6, directions: 'Chop.' };
  const page = recipeText('Side dish\nServes 2\nIngredients\n1 cup water\nMethod\nStir.');
  assert.deepEqual(applyPage(prior, '1 carrot', page, true), {
    fields: { name: 'Soup', servings: 6, directions: 'Chop.\nStir.' },
    lines: '1 carrot\n1 cup water',
  });
  assert.deepEqual(applyPage(prior, '1 carrot', page, false), {
    fields: { name: 'Side dish', servings: 2, directions: 'Stir.' },
    lines: '1 cup water',
  });
  assert.equal(applyPage(prior, '1 carrot', recipeText('Simmer.'), true).lines, '1 carrot');
});

test('a recipe with conflicting yields or an ingredient continuation keeps the uncertain text for review', () => {
  const ambiguous = recipeText(
    'Supper\nServes 4\nYield: 6 servings\nIngredients:\n2 cups milk\nDirections:\nWarm slowly.',
  );
  assert.equal(ambiguous.servings, undefined);
  assert.deepEqual(ambiguous.ingredients, ['2 cups milk']);
  assert.equal(ambiguous.directions, 'Serves 4\nYield: 6 servings\nWarm slowly.');
  const continued = recipeText('2 tsp salt\n1/2 cup stock\nDirections:\nStir for 1 minute.');
  assert.equal(continued.directions, '2 tsp salt\n1/2 cup stock\nStir for 1 minute.');
  assert.equal(continued.name, '');
  assert.deepEqual(continued.ingredients, []);
  const noYield = recipeText('Fritters\nServes 4–6\nIngredients\n1 egg');
  assert.equal(noYield.servings, undefined);
  assert.equal(noYield.directions, 'Serves 4–6');
});

test('review calls out possible lost fractions without silently changing measured text', () => {
  const questionable = [
    '172 cups flour',
    '11/4 cups milk',
    '1/2 cups flour',
    'Ys cup oil',
    '1% cups flour',
    '¥a cup sugar',
    'V5 tsp salt',
    '% cup sugar',
    '5 cup oil',
    '%4 cup sugar',
    '1§ cups flour',
    '1@ tsp soda',
  ];
  const clear = [
    '1/2 cup flour',
    '1½ cups flour',
    '3/4 cup sugar',
    '1 1/4 cups milk',
    '2 eggs',
    '½ tsp vanilla',
    '175 g butter',
    '50 ml oil',
    '⅓ cup oil',
    'Salt to taste',
  ];
  const page = [
    'Summer cake',
    'Serves 4',
    'Ingredients',
    ...clear,
    ...questionable,
    'Directions',
    'Bake at 350°F for 18 minutes.',
  ].join('\n');
  const findings = uncertainAmounts(page);
  assert.deepEqual(
    findings.map((f) => f.text),
    questionable,
  );
  assert.deepEqual(
    findings.map((f) => page.slice(f.start, f.end)),
    questionable,
  );
  assert.deepEqual(recipeText(page).ingredients, [...clear, ...questionable]);
});

test('a decorative rule above the title is never used as a recipe name or an ingredient', () => {
  const page = [
    '-______________________________',
    'Apple Cake',
    'Serves 8',
    'Ingredients',
    '3 cups flour',
    '2 eggs',
    'Directions',
    'Bake at 350 F for 45 minutes.',
  ].join('\n');
  assert.deepEqual(recipeText(page), {
    name: 'Apple Cake',
    servings: 8,
    ingredients: ['3 cups flour', '2 eggs'],
    directions: 'Bake at 350 F for 45 minutes.',
  });
  assert.equal(recipeText('———\nIngredients\n½ cup milk').name, '');
  assert.equal(
    recipeText('___\n---\nSweet-and-sour peas\nIngredients\n1 cup peas').name,
    'Sweet-and-sour peas',
  );
  assert.equal(recipeText('Ingredients\n2-3 apples\nDirections\nCool.').ingredients[0], '2-3 apples');
});

test('AI review points to spoon units and unreadable steps without guessing at them or changing other OCR', () => {
  const page =
    'Citrus cake\r\nIngredients\r\n1 cup flour\r\n  1/2 tsp salt \r\n 2 tablespoons oil\r\n¼ T. soda\r\nDirections\r\nStir for [?] minutes.\r\nMeasure 1tsp zest.';
  const lines = uncertainAmounts(page, true);
  assert.deepEqual(
    lines.map((line) => line.text),
    ['1/2 tsp salt', '2 tablespoons oil', '¼ T. soda', 'Stir for [?] minutes.', 'Measure 1tsp zest.'],
  );
  for (const line of lines) assert.equal(page.slice(line.start, line.end), line.text);
  assert.deepEqual(uncertainAmounts('1 tsp salt\n2 tbsp water'), []);
});
