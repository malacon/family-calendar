import assert from 'node:assert/strict';
import test from 'node:test';
import { blankCalendar } from '../../src/domain/seed.ts';
import { validated, type Dashboard, type Recipe } from '../../src/domain/model.ts';
import { shoppingTrip, reviewShopping, addShopping } from '../../src/domain/shopping.ts';
import { mealName, removeRecipe } from '../../src/domain/planner.ts';

function recipe(name: string, ingredients: string[]): Recipe {
  return {
    id: name,
    name,
    ingredients,
    servings: 4,
    directions: '',
    book: '',
    page: '',
    minutes: null,
    image: null,
    scan: null,
  };
}
function family(): Dashboard {
  const data = blankCalendar('Home', ['Quinn']);
  data.recipes = [
    recipe('Chowder', ['2 cups milk', '1 cup onions']),
    recipe('Biscuits', ['1 cup milk', '2 cups flour']),
  ];
  data.meals = [
    {
      day: '2026-12-31',
      time: '18:00',
      slot: 'Dinner',
      title: '',
      recipeId: 'Chowder',
      servings: 4,
      batch: 'pot',
      extra: 6,
      sides: [
        { title: '', recipeId: 'Biscuits', servings: 2 },
        { title: 'Salad', recipeId: null },
      ],
    },
    {
      day: '2027-01-01',
      time: '12:00',
      slot: 'Lunch',
      title: '',
      recipeId: null,
      leftoverFrom: 'pot',
      servings: 2,
    },
    {
      day: '2027-01-02',
      time: '18:00',
      slot: 'Dinner',
      title: '',
      recipeId: null,
      leftoverFrom: 'pot',
      servings: 4,
    },
  ];
  return data;
}

test('a prepared dish can feed several later meals and all dish names survive removing a recipe', () => {
  const data = validated(family());
  assert.equal(mealName(data, data.meals[0]), 'Chowder + Biscuits + Salad');
  assert.equal(mealName(data, data.meals[1]), 'Leftover Chowder');
  removeRecipe(data, 'Biscuits');
  removeRecipe(data, 'Chowder');
  const saved = validated(JSON.parse(JSON.stringify(data)));
  assert.equal(mealName(saved, saved.meals[0]), 'Chowder + Biscuits + Salad');
  assert.equal(mealName(saved, saved.meals[2]), 'Leftover Chowder');
});

test('changing, removing or moving a batch cannot orphan leftovers, overspend portions or eat them early', () => {
  const d = family();
  const prepared = d.meals[0];
  prepared.extra = 5;
  assert.throws(() => validated(d), /reserved|leftover/i);
  prepared.extra = 6;
  prepared.day = '2027-01-03';
  assert.throws(() => validated(d), /before/i);
  prepared.day = '2027-01-01';
  prepared.time = '10:00';
  assert.doesNotThrow(() => validated(d));
  prepared.sides![0].batch = 'pot';
  prepared.sides![0].extra = 1;
  assert.throws(() => validated(d), /duplicate|more than one/i);
  d.meals.shift();
  assert.throws(() => validated(d), /leftovers/i);
  const loop = family();
  loop.meals[1].batch = 'second';
  loop.meals[1].extra = 2;
  assert.throws(() => validated(loop), /leftovers/i);
});

test('a shopping trip counts the full batch and sides once and skips both leftover lunches and dinners across New Year', () => {
  const d = validated(family());
  const dates = {
    start: '2026-12-31',
    end: '2027-01-02',
    from: 'Dinner',
    slots: ['Breakfast', 'Lunch', 'Dinner'],
  } as const;
  const all = shoppingTrip(d, dates);
  assert.deepEqual(
    all.lines.map((row) => row.name),
    ['5 1/2 cups milk', '2 1/2 cups onions', '1 cup flour'],
  );
  assert.equal(all.meals.length, 3);
  assert.equal(all.lines[0].sources.length, 2);
  assert.deepEqual(shoppingTrip(d, { ...dates, start: '2027-01-01', from: 'Breakfast' }).lines, []);
  d.meals.push(
    { day: '2026-12-31', time: '09:00', slot: 'Breakfast', title: '', recipeId: 'Biscuits' },
    { day: '2027-01-02', time: '08:00', slot: 'Breakfast', title: '', recipeId: 'Biscuits' },
  );
  assert.deepEqual(
    shoppingTrip(d, { ...dates, slots: ['Breakfast'] }).lines.map((l) => l.name),
    ['1 cup milk', '2 cups flour'],
  );
  assert.equal(shoppingTrip(d, { ...dates, end: '2026-12-31' }).meals.length, 1);
  assert.equal(shoppingTrip(d, { ...dates, end: '2026-12-30' }).lines.length, 0);
});

test('review keeps staples for a pantry check, honors exact checked matches and protects manual quantities and sections', () => {
  const d = family();
  const list = d.lists[0];
  list.items.push(
    { id: 'home', title: 'Milk', quantity: '1 gallon', group: 'Dairy', done: false },
    { id: 'old', title: 'Onions', quantity: '2 1/2 cups', group: 'Produce', done: true },
    { id: 'soap', title: 'Soap', quantity: '2', group: 'Home', done: false },
  );
  const dates = { start: '2026-12-31', end: '2027-01-02', from: 'Dinner', slots: ['Dinner'] } as const;
  const { lines } = shoppingTrip(d, dates);
  const [milk, onions, flour] = reviewShopping(d, lines);
  assert.equal(milk.existing?.quantity, '1 gallon');
  assert.equal(milk.present, false);
  assert.equal(onions.existing?.done, true);
  assert.equal(flour.staple, true);
  addShopping(d, [onions, flour]);
  addShopping(d, [onions, flour]);
  assert.deepEqual(
    list.items.map((i) => [i.title, i.quantity, i.group, i.done]),
    [
      ['Milk', '1 gallon', 'Dairy', false],
      ['Onions', '2 1/2 cups', 'Produce', false],
      ['Soap', '2', 'Home', false],
      ['flour', '1 cup', 'For meals', false],
    ],
  );
  assert.ok(reviewShopping(d, lines)[2].present);
  d.staples = ['Milk'];
  assert.deepEqual(
    reviewShopping(d, lines).map((l) => l.staple),
    [true, false, false],
  );
});

test('a pantry check recognizes a staple with a qualification but keeps it separate from other kinds', () => {
  const d = family();
  d.recipes[0].ingredients = [
    'Salt, to taste',
    'Olive oil as needed',
    '1–2 tsp sugar',
    'Black pepper to taste',
    'Pepper jack cheese',
    'Seasoned salt',
    'Flour for dusting',
  ];
  d.meals = [
    {
      day: '2027-03-14',
      slot: 'Breakfast',
      time: '08:00',
      recipeId: d.recipes[0].id,
      title: '',
      servings: 5,
    },
  ];
  const dates = {
    start: '2027-03-14',
    end: '2027-03-14',
    from: 'Breakfast',
    slots: ['Breakfast'],
  } as const;
  const lines = reviewShopping(d, shoppingTrip(d, dates).lines);
  assert.deepEqual(
    lines.map((l) => l.staple),
    [true, true, true, true, false, false, true],
  );
  assert.deepEqual(
    lines.map((l) => l.name),
    d.recipes[0].ingredients,
  );
});

test('a handwritten tablespoon abbreviation cannot satisfy the teaspoon entry in grocery review', () => {
  const data = family();
  data.recipes[0].ingredients = ['1 t. salt'];
  data.lists[0].items.push({
    id: 'salt',
    title: '1 T. salt',
    quantity: '',
    group: 'Staples',
    done: false,
  });
  const { lines } = shoppingTrip(data, {
    start: '2026-12-31',
    end: '2026-12-31',
    from: 'Dinner',
    slots: ['Dinner'],
  });
  const [salt] = reviewShopping(data, lines);
  assert.equal(salt.staple, true);
  assert.equal(salt.present, false);
  assert.equal(salt.review, true);
  addShopping(data, [salt]);
  assert.equal(reviewShopping(data, lines)[0].present, true);
  assert.equal(data.lists[0].items.length, 2);
});

test('each unparsed package or range keeps its own source and purchase, even when one is already on the list', () => {
  const data = family();
  const packageLine = '1 (14 oz) can beans';
  data.recipes[0].ingredients = [packageLine, packageLine, '1–2 lemons', 'Rice', 'rice'];
  data.recipes[1].ingredients = [packageLine, '1–2 lemons', 'RICE'];
  const trip = shoppingTrip(data, {
    start: '2026-12-31',
    end: '2026-12-31',
    slots: ['Dinner'],
    from: 'Dinner',
  });
  const beans = trip.lines.filter((l) => l.name === packageLine);
  assert.deepEqual(
    beans.map((l) => l.sources.map((s) => s.recipe)),
    [['Chowder'], ['Chowder'], ['Biscuits']],
  );
  assert.equal(trip.lines.filter((l) => l.name === '1–2 lemons').length, 2);
  assert.equal(trip.lines.filter((l) => l.title.toLowerCase() === 'rice').length, 1);
  assert.ok(beans.every((l) => l.review));
  addShopping(data, [beans[0]]);
  let review = reviewShopping(data, beans);
  assert.deepEqual(
    review.map((l) => l.present),
    [true, false, false],
  );
  addShopping(
    data,
    review.filter((l) => !l.present),
  );
  const items = data.lists[0].items;
  assert.equal(items.filter((i) => i.title === packageLine).length, 3);
  items[1].done = true;
  review = reviewShopping(data, beans);
  assert.equal(review.filter((l) => l.present).length, 2);
  assert.equal(review.filter((l) => l.reopen).length, 1);
  addShopping(
    data,
    review.filter((l) => l.reopen),
  );
  assert.equal(data.lists[0].items.filter((i) => !i.done).length, 3);
  addShopping(data, beans);
  assert.equal(data.lists[0].items.length, 3);
});
