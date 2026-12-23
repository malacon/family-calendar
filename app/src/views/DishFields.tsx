import { MealIdeas } from './MealIdeas.tsx';
import { useApp } from '../context.ts';
import { fmt } from '../domain/dates.ts';
import { batches, dishName } from '../domain/dishes.ts';
import { newId, type Dashboard, type Dish, type Meal } from '../domain/model.ts';
import { Button, Choice, Segments, TextField } from '../ui.tsx';

type Kind = 'Recipe' | 'Quick meal' | 'Quick dish' | 'Leftovers';
export type DishDraft = {
  key: string;
  kind: Kind;
  id: string;
  name: string;
  servings: string;
  extra: string;
  batch: string;
  from: string;
};

export function draftDish(
  data: Dashboard,
  side: boolean,
  existing?: Dish,
  recipeId?: string,
): DishDraft {
  const id = existing?.recipeId ?? recipeId ?? '';
  const recipe = data.recipes.find((r) => r.id === id);
  const kind = existing?.leftoverFrom
    ? 'Leftovers'
    : recipe || (!existing && data.recipes.length)
      ? 'Recipe'
      : side
        ? 'Quick dish'
        : 'Quick meal';
  const servings = existing
    ? (existing.servings ?? recipe?.servings)
    : (data.preferences.servings ?? recipe?.servings);
  return {
    key: newId(),
    kind,
    id,
    name: existing?.title ?? '',
    servings: String(servings ?? ''),
    extra: String(existing?.extra ?? ''),
    batch: existing?.batch ?? newId(),
    from: existing?.leftoverFrom ?? '',
  };
}

export function plannedDish(draft: DishDraft): Dish {
  const { kind, id, name, extra, batch, from, servings } = draft;
  if (kind === 'Leftovers')
    return { recipeId: null, title: '', leftoverFrom: from, servings: Number(servings) };
  return {
    recipeId: kind === 'Recipe' ? id : null,
    title: kind === 'Recipe' ? '' : name.trim(),
    ...(servings ? { servings: Number(servings) } : {}),
    ...(Number(extra) ? { extra: Number(extra), batch } : {}),
  };
}

export function DishFields({
  row,
  index,
  update,
  remove,
  original,
  when,
}: {
  row: DishDraft;
  index: number;
  update: (changes: Partial<DishDraft>) => void;
  remove: () => void;
  original?: Meal;
  when: string;
}) {
  const { data, open } = useApp();
  function choose(id: string) {
    const recipe = data.recipes.find((r) => r.id === id);
    update({
      id,
      batch: newId(),
      servings: String(data.preferences.servings ?? recipe?.servings ?? ''),
    });
  }
  const number = 'Dish ' + (index + 1);
  const label = (first: string, other: string) => (index ? number + ' ' + other : first);
  const selected = data.recipes.find((r) => r.id === row.id);
  const sources = [...batches(data.meals, original)].filter(
    ([, entry]) =>
      entry.meal !== original && entry.meal.day + entry.meal.time < when && entry.remaining > 0,
  );
  const kinds: Kind[] = [index ? 'Quick dish' : 'Quick meal'];
  if (data.recipes.length) kinds.unshift('Recipe');
  if (sources.length || row.kind === 'Leftovers') kinds.push('Leftovers');
  return (
    <div class="dish-fields">
      {index > 0 && (
        <div class="dish-bar">
          <h3>{number}</h3>
          <Button kind="text" label={'Remove dish ' + (index + 1)} onClick={remove}>
            Remove
          </Button>
        </div>
      )}
      {kinds.length > 1 && (
        <Segments<Kind>
          label={label('Meal type', 'type')}
          options={kinds}
          value={row.kind}
          onChange={(kind) => update({ kind })}
        />
      )}
      {row.kind === 'Recipe' ? (
        <>
          <Choice
            label={label('Recipe', 'recipe')}
            value={row.id}
            required
            choices={[
              { value: '', name: 'Choose from Cookbooks' },
              ...data.recipes.map((r) => ({ value: r.id, name: r.name })),
            ]}
            onValue={choose}
          />
          <Button
            kind="text"
            label={label('Suggest a recipe', 'suggest a recipe')}
            onClick={() =>
              open(
                <MealIdeas
                  when={when}
                  servings={Number(row.servings) || data.preferences.servings}
                  pick={choose}
                />,
              )
            }
          >
            Suggest a recipe
          </Button>
          {selected && (
            <small>
              {[
                selected.book,
                selected.page && 'p. ' + selected.page,
                selected.servings
                  ? 'Original serves ' + selected.servings
                  : 'Serving size unknown · Check amounts by hand',
              ]
                .filter(Boolean)
                .join(' · ')}
            </small>
          )}
        </>
      ) : row.kind === 'Leftovers' ? (
        <Choice
          label={label('Leftovers from', 'leftovers from')}
          value={row.from}
          required
          choices={[
            { value: '', name: 'Choose reserved servings' },
            ...sources.map(([value, entry]) => ({
              value,
              name:
                dishName(data, entry.dish) +
                ' · ' +
                fmt(entry.meal.day, 'short') +
                ' · ' +
                entry.remaining +
                ' left',
            })),
          ]}
          onValue={(from) => {
            const left = sources.find(([id]) => id === from)?.[1].remaining;
            update({
              from,
              servings: left ? String(Math.min(left, data.preferences.servings ?? left)) : '',
            });
          }}
        />
      ) : (
        <TextField
          label={label('Meal name', 'name')}
          placeholder={index ? 'e.g. Green salad' : 'e.g. Breakfast for dinner'}
          required
          maxLength={90}
          value={row.name}
          onValue={(name) => update({ name })}
        />
      )}
      <div class="field-row">
        <TextField
          type="number"
          label={label('Servings for this meal', 'servings')}
          inputMode="numeric"
          min={1}
          max={999}
          placeholder={selected?.servings ? String(selected.servings) : 'Optional'}
          required={row.kind === 'Leftovers' || Number(row.extra) > 0}
          value={row.servings}
          onValue={(servings) => update({ servings })}
        />
        {row.kind !== 'Leftovers' && (
          <TextField
            type="number"
            inputMode="numeric"
            label={label('Extra servings', 'extra servings')}
            placeholder="0"
            min={0}
            max={999}
            value={row.extra}
            onValue={(extra) => update({ extra })}
          />
        )}
      </div>
      {row.kind !== 'Leftovers' && Number(row.extra) > 0 && (
        <small>
          Make {Number(row.servings) + Number(row.extra)} servings. Reserve {row.extra} to use in later
          meals.
        </small>
      )}
    </div>
  );
}
