import type { Dashboard, Meal, Dish } from './model.ts';

// The first dish keeps the original meal fields so older meals need no migration.
export function dishes(meal: Meal): Dish[] {
  return [meal, ...(meal.sides ?? [])];
}

export function preparedDish(data: Dashboard, dish: Dish) {
  if (!dish.leftoverFrom) return dish;
  return data.meals.flatMap(dishes).find((d) => d.batch === dish.leftoverFrom);
}

// One recipe may be cooked twice or reheated alongside a fresh batch.
// Keep the position in the complete meal, including any quick dishes.
export function recipesForMeal(data: Dashboard, meal?: Meal) {
  if (!meal) return [];
  return dishes(meal).flatMap((dish, index) => {
    const source = preparedDish(data, dish);
    const recipe = data.recipes.find((r) => r.id === source?.recipeId);
    return recipe ? [{ recipe, index, dish }] : [];
  });
}

export function dishName(data: Dashboard, dish: Dish) {
  const source = preparedDish(data, dish);
  const name = data.recipes.find((r) => r.id === source?.recipeId)?.name || source?.title || '';
  return dish.leftoverFrom ? 'Leftover ' + name : name;
}

export function batches(meals: Meal[], editing?: Meal) {
  const saved = new Map<string, { dish: Dish; meal: Meal; remaining: number }>();
  for (const meal of meals) {
    for (const dish of dishes(meal)) {
      if (dish.leftoverFrom) {
        if (dish.recipeId || dish.title || dish.batch || dish.extra || !dish.servings)
          throw Error(
            'Choose a source and servings for leftovers. Reserve extra portions on the original dish.',
          );
      } else if (!dish.recipeId && !dish.title.trim()) {
        throw Error('Name this meal or choose a recipe.');
      } else if (dish.batch || dish.extra) {
        if (!dish.batch || !dish.extra || !dish.servings)
          throw Error('Enter the servings to eat now and the leftovers to reserve.');
        if (saved.has(dish.batch))
          throw Error('Duplicate batch. Give each prepared dish its own reserved servings.');
        saved.set(dish.batch, { dish, meal, remaining: dish.extra });
      }
    }
  }
  for (const meal of meals) {
    if (meal === editing) continue;
    for (const dish of dishes(meal)) {
      if (!dish.leftoverFrom) continue;
      const source = saved.get(dish.leftoverFrom);
      if (!source) throw Error('A later meal uses these leftovers. Change that meal first.');
      if (source.meal.day + source.meal.time >= meal.day + meal.time)
        throw Error('Plan the original dish before the meal that uses its leftovers.');
      source.remaining -= dish.servings!;
      if (source.remaining < 0)
        throw Error(
          'These leftovers exceed the reserved servings. Reserve more on the original dish or reduce this meal.',
        );
    }
  }
  return saved;
}
