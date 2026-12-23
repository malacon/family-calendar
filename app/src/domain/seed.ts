import { addDays, dateKey, weekday } from './dates.ts';
import {
  colors,
  groceryId,
  newId,
  validated,
  type CalendarEvent,
  type Dashboard,
  type Recipe,
  type SharedList,
} from './model.ts';

export function blankCalendar(household: string, names: string[]): Dashboard {
  return validated({
    version: 1,
    household,
    members: names.map((name, index) => ({ id: newId(), name, color: colors[index % colors.length] })),
    events: [],
    chores: [],
    meals: [],
    recipes: [],
    photos: [],
    lists: [{ id: groceryId, name: 'Groceries', items: [], note: '' }],
    preferences: {
      servings: names.length,
      weekStart: 0,
      use24h: false,
      idleMinutes: 2,
      slideSeconds: 10,
      showSamples: true,
    },
  });
}

function sampleList(id: string, name: string, rows: string[][], note = ''): SharedList {
  return {
    id,
    name,
    note,
    items: rows.map(([title, quantity = '', group = '']) => ({
      id: newId(),
      title,
      quantity,
      group,
      done: title === 'Apples',
    })),
  };
}

function sampleRecipes(): Recipe[] {
  const create = (
    name: string,
    image: Recipe['image'],
    book: string,
    page: string,
    minutes: number,
    ingredients: string[],
    directions: string,
  ): Recipe => ({
    id: newId(),
    name,
    image,
    book,
    page,
    servings: 4,
    minutes,
    ingredients,
    directions,
    scan: null,
  });
  return [
    create(
      'Penne marinara',
      'pasta',
      'Weeknight Suppers',
      '24',
      25,
      ['Penne', 'Tomatoes', 'Garlic', 'Basil'],
      'Toss the penne in warm tomato sauce. Finish with basil.',
    ),
    create(
      'Lemon chicken & potatoes',
      'chicken',
      'The Family Table',
      '86',
      55,
      ['Chicken', 'Baby potatoes', 'Lemons', 'Rosemary'],
      'Marinate with lemon and rosemary. Roast with the potatoes using the directions on page 86.',
    ),
    create(
      'Chicken tacos',
      'tacos',
      'Weeknight Suppers',
      '42',
      20,
      ['Chicken', 'Tortillas', 'Cabbage', 'Lime'],
      'Warm the tortillas. Fill with shredded roast chicken, cabbage and a squeeze of lime.',
    ),
    create(
      'Baked pasta',
      'pasta',
      'Nonna’s Kitchen',
      '57',
      40,
      ['Pasta', 'Mozzarella', 'Marinara'],
      'Layer the pasta and marinara in a baking dish. Scatter mozzarella over the top.',
    ),
    create(
      'Pizza night',
      'pizza',
      'The Family Table',
      '98',
      30,
      ['Pizza dough', 'Tomato sauce', 'Mozzarella'],
      'Set out toppings in small bowls and let everyone make a pizza.',
    ),
    create(
      'Roast chicken',
      'chicken',
      'The Family Table',
      '104',
      75,
      ['Chicken', 'Carrots', 'Onions'],
      'Use the roasting directions in The Family Table. Save leftovers for lunch.',
    ),
    create(
      'Taco bowls',
      'tacos',
      'Weeknight Suppers',
      '51',
      25,
      ['Rice', 'Black beans', 'Salsa', 'Avocado'],
      'Layer the warm rice and beans. Top with salsa and sliced avocado.',
    ),
  ];
}

// Anchor examples to the day this profile is created. Never move a saved appointment at startup.
export function demoCalendar(today = dateKey()): Dashboard {
  const d = blankCalendar('Baker family', ['Craig', 'Sam', 'Lucy']);
  // Keep the reference dashboard's original colors independent of setup defaults.
  d.members[0].color = 'Clay';
  d.members[1].color = 'Sage';
  d.members[2].color = 'Plum';
  const [craig, sam, lucy] = d.members.map((m) => m.id);
  const event = (
    offset: number,
    time: string | null,
    title: string,
    personId: string | null = null,
    repeat: CalendarEvent['repeat'] = 'once',
  ) => {
    const day = addDays(today, offset);
    d.events.push({
      id: newId(),
      title,
      personId,
      day,
      time,
      lastDay: null,
      end: null,
      location: '',
      notes: '',
      repeat,
      until: repeat === 'once' ? null : addDays(today, 56),
      skip: [],
    });
  };
  event(0, '08:15', 'Dentist appointment', craig);
  event(0, '15:30', 'Soccer practice', sam);
  event(-21, '16:45', 'Piano lesson', lucy, 'weekly');
  event(0, '18:30', 'Family dinner');
  event(-22, '08:30', 'Staff meeting', craig, 'weekly');
  event(-1, '17:30', 'Library', lucy);
  event(-2, '10:00', 'Brunch');
  event(-5, '17:30', 'School fair');
  event(-8, '18:00', 'Book club', craig);
  event(-19, '09:00', 'Soccer game', sam);
  event(-12, '16:00', 'Art club', lucy);
  event(-11, '09:00', 'Soccer game', sam);
  event(1, '07:30', 'School drop-off', craig);
  event(1, '16:00', 'Art club', lucy, 'weekly');
  event(2, '15:30', 'Soccer practice', sam, 'weekly');
  event(2, '18:00', 'Book club', craig);
  event(3, '18:00', 'Movie night');
  event(4, '09:00', 'Soccer game', sam, 'weekly');
  event(4, '12:30', 'Lunch with Grandma');
  event(5, '10:00', 'Brunch');
  event(12, '11:00', 'Picnic');
  event(17, '18:00', 'Movie night');
  event(18, null, 'Family road trip');

  d.chores = [
    ['Feed the dog', sam, true, true],
    ['Unload dishwasher', lucy, true, false],
    ['Take out recycling', craig, true, false],
    ['Pay water bill', craig, false, true],
    ['Walk the dog', craig, false, false],
    ['Pack soccer bag', sam, false, false],
    ['Set the table', sam, false, false],
    ['Practice piano', lucy, false, false],
    ['Water plants', lucy, false, false],
  ].map(([title, personId, pinned, done]) => ({
    id: newId(),
    title: String(title),
    personId: String(personId),
    pinned: !!pinned,
    start: today,
    repeat: title === 'Pay water bill' ? 'once' : 'daily',
    doneOn: done ? today : null,
  }));

  d.lists = [
    sampleList(
      groceryId,
      'Groceries',
      [
        ['Lemons', '3', 'Produce'],
        ['Baby potatoes', '2 lb', 'Produce'],
        ['Spinach', '1 bag', 'Produce'],
        ['Apples', '6', 'Produce'],
        ['Milk', '1 gal', 'Dairy & eggs'],
        ['Greek yogurt', '32 oz', 'Dairy & eggs'],
        ['Eggs', '12', 'Dairy & eggs'],
        ['Butter', '1 lb', 'Dairy & eggs'],
      ],
      'We already have olive oil.',
    ),
    sampleList(newId(), 'Household', [['Dish soap'], ['Paper towels'], ['Dog food']]),
    sampleList(newId(), 'Weekend errands', [['Return library books'], ['Pick up dry cleaning']]),
    sampleList(newId(), 'Packing', [['Water bottles'], ['Sunscreen'], ['Beach towels']]),
  ];

  d.recipes = sampleRecipes();
  const dayOffset = (weekday(today) + 6) % 7;
  for (let offset = -dayOffset; offset <= 7; offset++) {
    const recipe = d.recipes[(offset + 8) % 7];
    d.meals.push({
      slot: 'Dinner',
      day: addDays(today, offset),
      time: '18:30',
      recipeId: recipe.id,
      title: '',
    });
  }
  return validated(d);
}
