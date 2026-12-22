import { useState } from 'preact/hooks';
import { useApp } from '../context.ts';
import { rangeLabel, type Day } from '../domain/dates.ts';
import { groceryId, type Recipe } from '../domain/model.ts';
import { addIngredients, groceryLines, normalizeItem } from '../domain/planner.ts';
import { Button, Check, Empty, FormActions, Modal } from '../ui.tsx';

type Selection = { recipe: Recipe; week?: never } | { recipe?: never; week: Day[] };

export function Groceries({ recipe, week }: Selection) {
  const { data, change, go } = useApp();
  const list = data.lists.find((l) => l.id === groceryId)!;
  const onList = new Set(list.items.filter((i) => !i.done).map((i) => normalizeItem(i.title)));
  const meals = week
    ? data.meals
        .filter((m) => week.includes(m.day))
        .sort((a, b) => (a.day + a.time).localeCompare(b.day + b.time))
    : [];
  const recipes = recipe
    ? [recipe]
    : meals.flatMap((meal) => {
        const source = data.recipes.find((r) => r.id === meal.recipeId);
        return source?.ingredients.length ? [source] : [];
      });
  const lines = groceryLines(recipes);
  const selectable = lines
    .filter((line) => !onList.has(normalizeItem(line.name)))
    .map((line) => line.name);
  const [chosen, setChosen] = useState(selectable);
  const openList = () => go('Lists', { listId: groceryId });
  const add = async () => {
    if (
      chosen.length &&
      (await change((d) => addIngredients(d, chosen), chosen.length + ' added to ' + list.name))
    ) {
      openList();
    }
  };
  return (
    <Modal
      wide={!!week}
      className="grocery-review"
      title={week ? 'Weekly groceries' : 'Add to ' + list.name}
      subtitle={
        week ? rangeLabel(week[0], week[6], true) + ' · Breakfast, lunch and dinner' : recipe.name
      }
      protectDraft={false}
      onSave={lines.length ? add : undefined}
      footer={
        lines.length ? (
          <FormActions save={'Add selected (' + chosen.length + ')'} disabled={!chosen.length} />
        ) : undefined
      }
    >
      {week && !!lines.length && (
        <div class="grocery-summary">
          <p>
            {meals.length === 1
              ? 'One planned meal has ingredients.'
              : 'Ingredients from ' + recipes.length + ' of ' + meals.length + ' meals.'}{' '}
            Check quantities for items used more than once.
          </p>
          {!!selectable.length && (
            <Button kind="text" onClick={() => setChosen(chosen.length ? [] : selectable)}>
              {chosen.length ? 'Clear selection' : 'Select all'}
            </Button>
          )}
        </div>
      )}
      {lines.length ? (
        <div>
          {lines.map(({ name, sources }) => {
            const present = onList.has(normalizeItem(name));
            return (
              <div class="task-line" key={name}>
                <Check
                  disabled={present}
                  checked={present || chosen.includes(name)}
                  onChange={(add) =>
                    setChosen((old) => (add ? [...old, name] : old.filter((l) => l !== name)))
                  }
                >
                  <span>
                    {name}
                    {week && (
                      <small class="grocery-sources">
                        {sources.length > 1 && sources.length + ' meals · '}
                        {[...new Set(sources)].join(', ')}
                      </small>
                    )}
                  </span>
                  {present && <small>On list</small>}
                </Check>
              </div>
            );
          })}
        </div>
      ) : (
        <Empty icon="basket">
          {meals.length
            ? 'These meals have no ingredient lists yet. Add ingredients in Cookbooks to use them here.'
            : 'Plan a meal with a recipe to see its ingredients here.'}
        </Empty>
      )}
      <Button kind="text" onClick={openList}>
        View grocery list
      </Button>
    </Modal>
  );
}
