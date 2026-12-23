import assert from 'node:assert/strict';
import test from 'node:test';
import { ingredientLines } from '../../src/domain/ingredients.ts';

test('cook for six from four without rounding fractions or scaling ranges, packages or an unknown yield', () => {
  const recipe = {
    name: 'Sauce',
    servings: 4,
    ingredients: [
      '½ cup milk',
      '1 1/3 tbsp oil',
      '2 eggs',
      '1½ cups rice',
      '0.25 tsp pepper',
      '1–2 lemons',
      '1 (14 oz) can beans',
      'Salt to taste',
    ],
  };
  const lines = ingredientLines([{ recipe, portions: 6 }]);
  assert.deepEqual(
    lines.map((l) => l.name),
    [
      '3/4 cup milk',
      '2 tbsp oil',
      '3 eggs',
      '2 1/4 cups rice',
      '3/8 tsp pepper',
      '1–2 lemons',
      '1 (14 oz) can beans',
      'Salt to taste',
    ],
  );
  assert.deepEqual(
    lines.map((l) => l.review),
    [false, false, false, false, false, true, true, true],
  );
  assert.equal(lines[0].sources[0].original, '½ cup milk');
  assert.equal(recipe.ingredients[0], '½ cup milk');
  const [unscaled] = ingredientLines([{ recipe: { ...recipe, servings: null }, portions: 6 }]);
  assert.equal(unscaled.name, '½ cup milk');
  assert.equal(unscaled.review, true);
});

test('trip totals combine compatible amounts, preserve each dish and keep distinct preparations, dimensions and unknown lines apart', () => {
  const cook = {
    name: 'Soup',
    servings: 4,
    ingredients: [
      '½ cup Milk',
      '1 lb carrots',
      '500 g potatoes',
      '1 tsp salt',
      '2 eggs',
      '1 cup chopped carrots',
      'Rice',
      'rice',
    ],
  };
  const side = {
    name: 'Sauce',
    servings: 2,
    ingredients: [
      '4 tbsp milk',
      '8 oz Carrots',
      '1kg potatoes',
      '2 teaspoons Salt',
      '1 egg',
      '1 cup carrots',
      '100ml milk',
      'RICE',
    ],
  };
  const lines = ingredientLines([{ recipe: cook, portions: 6 }, { recipe: side }]);
  assert.deepEqual(
    lines.map((l) => l.name),
    [
      '1 cup Milk',
      '2 lb carrots',
      '1750 g potatoes',
      '3 1/2 tsp salt',
      '4 eggs',
      '1 1/2 cups chopped carrots',
      'Rice',
      '1 cup carrots',
      '100 ml milk',
    ],
  );
  assert.deepEqual(
    lines[0].sources.map((s) => s.scaled),
    ['3/4 cup Milk', '4 tbsp milk'],
  );
  assert.equal(lines[6].sources.length, 2);
  assert.equal(lines[6].review, true);
  const oneThird = { name: 'Cake', servings: 3, ingredients: ['1 cup sugar'] };
  assert.equal(ingredientLines(Array(3).fill({ recipe: oneThird, portions: 1 }))[0].quantity, '1 cup');
});

test('scaling and consolidation agree on count names and flag indefinite measures, instructions and package sizes', () => {
  const recipe = {
    name: 'Filling',
    servings: 2,
    ingredients: [
      '1 egg',
      '1 lemon',
      '2 onions',
      '1 cup or more flour',
      '3 jars of jam',
      '1 small bag spinach',
      '2 cups water or stock',
      '10 minutes resting time',
      '1 cup plus a little extra milk',
      '2 to 3 eggs',
      '1 teaspoon salt, to taste',
    ],
  };
  const scaled = ingredientLines([{ recipe, portions: 4 }]);
  assert.deepEqual(
    scaled.map((l) => l.name),
    ['2 eggs', '2 lemons', '4 onions', ...recipe.ingredients.slice(3)],
  );
  assert.ok(scaled.slice(3).every((l) => l.review));
  assert.equal(ingredientLines([{ recipe, portions: 1 }])[2].name, '1 onion');
  const two = ingredientLines([{ recipe }, { recipe: { ...recipe, ingredients: ['2 eggs'] } }]);
  assert.equal(two[0].name, '3 eggs');
  assert.equal(two[0].sources[0].scaled, '1 egg');
});

test('an unknown yield and heat or time instructions always need a human check in a shopping preview', () => {
  const recipe = { name: 'Flatbread', servings: null, ingredients: ['1 cup water'] };
  const [line] = ingredientLines([{ recipe }]);
  assert.equal(line.name, '1 cup water');
  assert.equal(line.review, true);
  const instructions = [
    '400 F oven',
    '190 Celsius',
    '1 hr rest',
    '12 min. until browned',
    '1 pinch salt',
    '1 dash oil',
  ];
  const steps = ingredientLines([
    { recipe: { ...recipe, servings: 4, ingredients: instructions }, portions: 8 },
  ]);
  assert.deepEqual(
    steps.map((s) => s.name),
    instructions,
  );
  assert.ok(steps.every((s) => s.review));
});

test('printed fraction slashes scale like typed ones and fluid ounces stay separate from weights', () => {
  const ingredients = [
    '1⁄2 cup stock',
    '1 / 4 cup stock',
    '1 1 ⁄ 2 teaspoons oil',
    '2 fl. oz. stock',
    '3 oz stock',
    '1 fluid ounce vinegar',
    '1 tablespoon vinegar',
  ];
  const lines = ingredientLines([{ recipe: { name: 'Braise', servings: 4, ingredients }, portions: 8 }]);
  assert.deepEqual(
    lines.map((l) => l.name),
    ['2 cups stock', '3 tsp oil', '6 oz stock', '3 fl oz vinegar'],
  );
  assert.deepEqual(
    lines[0].sources.map((s) => s.original),
    ['1⁄2 cup stock', '1 / 4 cup stock', '2 fl. oz. stock'],
  );
  assert.deepEqual(ingredients[2], '1 1 ⁄ 2 teaspoons oil');
});

test('case-sensitive single-letter cookbook measures require review and never merge as counts', () => {
  const ingredients = ['1 T. salt', '1 t. salt', '1 T sugar', '1 t sugar', '1 c. flour', '1 C. flour'];
  const lines = ingredientLines([{ recipe: { name: 'Batter', servings: 4, ingredients }, portions: 8 }]);
  assert.deepEqual(
    lines.map((l) => l.name),
    ingredients,
  );
  assert.ok(lines.every((l) => l.review));
});

test('trip totals stay exact for 1–12 servings with 0–6 reserved portions and two different yields', () => {
  // Read back what the shopper actually sees. Compare by cross-multiplying
  // the result in teaspoons to avoid sharing production conversion helpers.
  const side = { name: 'Side', servings: 4, ingredients: ['1 tbsp stock'] };
  let checked = 0;
  for (let yieldSize = 1; yieldSize <= 12; yieldSize++) {
    const main = { name: 'Main', servings: yieldSize, ingredients: ['1/2 cup stock'] };
    for (let guests = 1; guests <= 12; guests++)
      for (let extra = 0; extra <= 6; extra++) {
        const lines = ingredientLines([
          { recipe: main, portions: guests + extra },
          { recipe: side, portions: guests },
        ]);
        assert.equal(lines.length, 1);
        assert.equal(lines[0].sources.length, 2);
        const [quantity, unit] = lines[0].quantity.split(/ (?=cups?$)/);
        assert.match(unit, /^cups?$/);
        const parts = quantity.split(' ');
        const [num, den = 1] = parts.pop()!.split('/').map(Number);
        const top = Number(parts[0] ?? 0) * den + num;
        // First dish uses 24 teaspoons per original batch. The side uses
        // three teaspoons per four portions, with no planned leftovers.
        assert.equal(
          48 * top * yieldSize * 4,
          den * (24 * (guests + extra) * 4 + 3 * guests * yieldSize),
        );
        checked++;
      }
  }
  assert.equal(checked, 1008);
});
