import { useState } from 'preact/hooks';
import { useApp } from '../context.ts';
import { fmt, type Day } from '../domain/dates.ts';
import {
  foodImages,
  groceryId,
  newId,
  put,
  recipePages,
  type Recipe,
  type Slot,
} from '../domain/model.ts';
import { applyPage, distinctLabels } from '../domain/cookbooks.ts';
import { mealAt, removeRecipe } from '../domain/planner.ts';
import { recipesForMeal } from '../domain/dishes.ts';
import { scaledIngredients } from '../domain/ingredients.ts';
import { Cooking } from './Cooking.tsx';
import { PageViewer, usePages } from './RecipePages.tsx';
import { foodUrl, pictureUrl } from '../pictures.ts';
import { Button, Choice, Confirm, Empty, Field, FormActions, Modal, TextField } from '../ui.tsx';
import { Icon } from '../icons.tsx';
import { Groceries } from './Groceries.tsx';
import { MealEditor } from './Meals.tsx';

type Target = { day: Day; slot: Slot };
type RecipeTarget = Target & { id: string; dishIndex?: number };

function citation(recipe: Recipe) {
  return [recipe.book, recipe.page && 'p. ' + recipe.page].filter(Boolean).join(' · ');
}

function Stars({ value }: { value: number }) {
  return (
    <span class="stars" role="img" aria-label={value + ' out of 5 stars'}>
      {'★'.repeat(value)}
      {'☆'.repeat(5 - value)}
    </span>
  );
}

export function Library({ day, slot }: Target) {
  const { data, open } = useApp();
  const [query, setQuery] = useState('');
  const [book, setBook] = useState('');
  const [tag, setTag] = useState('');
  const [rating, setRating] = useState('0');
  const options = (any: string, names: string[]) => [
    { value: '', name: any },
    ...distinctLabels(names)
      .sort((a, b) => a.localeCompare(b))
      .map((name) => ({ name, value: name.toLowerCase() })),
  ];
  const words = query.trim().toLowerCase().split(/\s+/);
  const filtered = !!(book || tag || Number(rating) || query);
  const recipes = data.recipes.filter((r) => {
    if (book && book !== r.book.toLowerCase()) return false;
    if (tag && !r.tags?.some((t) => t.toLowerCase() === tag)) return false;
    if ((r.rating ?? 0) < Number(rating)) return false;
    const text = [r.name, r.book, r.page, ...(r.tags ?? []), ...r.ingredients, r.directions, r.notes]
      .join(' ')
      .toLowerCase();
    return words.every((w) => text.includes(w));
  });
  return (
    <Modal title="Family cookbooks" wide className="library" subtitle={slot + ' · ' + fmt(day)}>
      <div class="library-toolbar">
        <Button kind="primary" icon="plus" onClick={() => open(<RecipeEditor day={day} slot={slot} />)}>
          Type recipe
        </Button>
        <Button
          kind="quiet"
          icon="Photos"
          onClick={() => open(<RecipeEditor day={day} slot={slot} scan />)}
        >
          Choose scan or photo
        </Button>
      </div>
      {data.recipes.length > 0 && (
        <>
          <input
            class="text-input"
            type="search"
            placeholder="Search recipes, ingredients, page numbers or notes"
            aria-label="Search recipes"
            value={query}
            onInput={(e) => setQuery(e.currentTarget.value)}
          />
          <div class="recipe-filters">
            <Choice
              label="Filter by cookbook"
              value={book}
              onValue={setBook}
              choices={options(
                'All cookbooks',
                data.recipes.map((r) => r.book),
              )}
            />
            <Choice
              label="Filter by food type"
              value={tag}
              onValue={setTag}
              choices={options(
                'All food types',
                data.recipes.flatMap((r) => r.tags ?? []),
              )}
            />
            <Choice
              label="Minimum rating"
              value={rating}
              onValue={setRating}
              choices={[0, 1, 2, 3, 4, 5].map((n) => ({
                value: String(n),
                name: n ? '★ ' + n + ' and up' : 'Any rating',
              }))}
            />
          </div>
          {filtered && (
            <Button
              kind="text"
              onClick={() => {
                setBook('');
                setTag('');
                setRating('0');
                setQuery('');
              }}
            >
              Clear filters
            </Button>
          )}
        </>
      )}
      <div>
        {recipes.map((r) => (
          <button
            class="option-row recipe-link"
            type="button"
            key={r.id}
            onClick={() => open(<RecipeDetails id={r.id} day={day} slot={slot} />)}
          >
            {r.image || r.scan ? (
              <img
                loading="lazy"
                decoding="async"
                src={r.image ? foodUrl(r.image) : pictureUrl(r.scan!)}
                alt=""
              />
            ) : (
              <span class="dish-icon">
                <Icon name="book" />
              </span>
            )}
            <span>
              {r.name}
              {r.rating && <Stars value={r.rating} />}
            </span>
            <small>{citation(r)}</small>
            <Icon name="next" />
          </button>
        ))}
        {!recipes.length && (
          <Empty icon="book">
            {filtered ? 'No matching recipes' : 'Add your first recipe or a photo of a cookbook page.'}
          </Empty>
        )}
      </div>
    </Modal>
  );
}

export function RecipeChoices({ day, slot, id }: Target & { id?: string }) {
  const { data, open } = useApp();
  const choices = recipesForMeal(data, mealAt(data, day, slot)).filter(
    (entry) => !id || entry.recipe.id === id,
  );
  return (
    <Modal title="Recipes for this meal">
      {choices.map(({ recipe, dish, index }) => (
        <Button
          key={index}
          kind="quiet"
          onClick={() => open(<RecipeDetails id={recipe.id} day={day} slot={slot} dishIndex={index} />)}
        >
          {choices.some((other) => other.index !== index && other.recipe.name === recipe.name)
            ? 'Dish ' + (index + 1) + ' · '
            : ''}
          {dish.leftoverFrom ? 'Leftover ' : ''}
          {recipe.name}
        </Button>
      ))}
    </Modal>
  );
}

export function RecipeDetails({ id, day, slot, dishIndex }: RecipeTarget) {
  const { data, open, close, go } = useApp();
  const [original, showOriginal] = useState(false);
  const recipe = data.recipes.find((r) => r.id === id);
  if (!recipe) return null;
  const matches = recipesForMeal(data, mealAt(data, day, slot)).filter(
    (entry) => entry.recipe.id === id && (dishIndex === undefined || entry.index === dishIndex),
  );
  if (matches.length > 1) return <RecipeChoices day={day} slot={slot} id={id} />;
  const planned = matches[0]?.dish;
  const total =
    planned?.servings && !planned.leftoverFrom ? planned.servings + (planned.extra ?? 0) : undefined;
  const adjusted = total && recipe.servings && total !== recipe.servings;
  const portions = adjusted && !original ? total : undefined;
  const scaled = portions ? scaledIngredients({ recipe, portions }) : [];
  const ingredients = portions ? scaled.map((l) => l.name) : recipe.ingredients;
  return (
    <Modal
      title={recipe.name}
      subtitle={citation(recipe)}
      wide
      className="recipe-details"
      footer={
        <>
          <Button
            kind="text"
            icon="edit"
            onClick={() => open(<RecipeEditor recipe={recipe} day={day} slot={slot} />)}
          >
            Edit
          </Button>
          <span class="push" />
          {planned?.leftoverFrom ? null : recipe.ingredients.length > 0 ? (
            <Button kind="quiet" onClick={() => open(<Groceries recipe={recipe} portions={portions} />)}>
              Add to groceries
            </Button>
          ) : (
            <Button kind="quiet" onClick={() => go('Lists', { listId: groceryId })}>
              Groceries
            </Button>
          )}
          {planned ? (
            <Button kind="primary" onClick={() => close()}>
              Done
            </Button>
          ) : (
            <Button
              kind="primary"
              onClick={() => open(<MealEditor recipeId={id} day={day} slot={slot} />)}
            >
              Use for {fmt(day, 'short')}
            </Button>
          )}
        </>
      }
    >
      <div class="recipe-layout">
        <div class="recipe-cover">
          {recipe.image ? (
            <img src={foodUrl(recipe.image)} alt="" />
          ) : recipe.scan ? (
            <img class="paper-page" src={pictureUrl(recipe.scan)} alt="" />
          ) : (
            <img class="recipe-farm" src="assets/farm.svg" alt="" />
          )}
          {(recipe.servings || recipe.minutes) && (
            <small>
              {[
                recipe.servings && 'Serves ' + recipe.servings,
                recipe.minutes && recipe.minutes + ' min',
              ]
                .filter(Boolean)
                .join(' · ')}
            </small>
          )}
          {recipe.scan && (
            <Button kind="quiet" icon="book" onClick={() => open(<PageViewer recipe={recipe} />)}>
              {recipe.additionalScans?.length ? 'View pages' : 'View page'}
            </Button>
          )}
          {planned && (
            <div class="note">
              <strong>
                {planned.leftoverFrom ? 'Leftovers for ' : 'Planned '}
                {slot.toLowerCase()}
              </strong>
              {fmt(day)}
              {total ? ' · Make ' + total + ' servings' : ''}
            </div>
          )}
          {adjusted && (
            <Button kind="quiet" onClick={() => showOriginal(!original)}>
              {original ? 'Amounts for ' + total : 'Original amounts'}
            </Button>
          )}
          {(recipe.ingredients.length > 0 || recipe.directions) && (
            <Button
              kind="primary"
              onClick={() =>
                open(
                  <Cooking
                    recipe={recipe}
                    ingredients={ingredients}
                    check={scaled.map((line) => line.review)}
                    servings={portions ?? recipe.servings}
                    showPage={() => open(<PageViewer recipe={recipe} />)}
                  />,
                )
              }
            >
              Start cooking
            </Button>
          )}
        </div>
        <div class="recipe-copy">
          {recipe.rating || recipe.tags?.length ? (
            <div class="recipe-meta">
              {recipe.rating && <Stars value={recipe.rating} />}
              {recipe.tags?.join(' · ')}
            </div>
          ) : null}
          {!!recipe.ingredients.length && (
            <>
              <h3>Ingredients{portions ? ' for ' + portions : ''}</h3>
              {total && !recipe.servings && (
                <small>Original servings unknown. Check quantities before cooking.</small>
              )}
              <ul>
                {ingredients.map((item, index) => (
                  <li key={index}>
                    {item}
                    {scaled[index]?.review && <small> · Check amount</small>}
                  </li>
                ))}
              </ul>
            </>
          )}
          {!!recipe.directions && (
            <>
              <h3>Method & notes</h3>
              <p>{recipe.directions}</p>
            </>
          )}
          {recipe.notes && (
            <div class="recipe-notes">
              <h3>Personal notes</h3>
              <p>{recipe.notes}</p>
            </div>
          )}
          {!recipe.directions && !recipe.ingredients.length && (
            <p>
              {recipe.scan
                ? 'Open the page to read the recipe.'
                : citation(recipe) || 'Edit this recipe to add ingredients and instructions.'}
            </p>
          )}
        </div>
      </div>
    </Modal>
  );
}

function RecipeEditor({
  recipe,
  day,
  slot,
  scan = false,
}: Target & { recipe?: Recipe; scan?: boolean }) {
  const { open, close, replace, change, task, setError } = useApp();
  const [draft, set] = useState<Recipe>(
    () =>
      recipe ?? {
        id: newId(),
        name: '',
        book: '',
        page: '',
        servings: null,
        minutes: null,
        ingredients: [],
        directions: '',
        image: null,
        scan: null,
      },
  );
  const [initial] = useState(draft);
  const [lines, setLines] = useState(draft.ingredients.join('\n'));
  const [types, setTypes] = useState(draft.tags?.join(', ') ?? '');
  const update = (patch: Partial<Recipe>) => set((old) => ({ ...old, ...patch }));
  const pages = usePages(
    draft,
    !!(draft.name || draft.directions || draft.servings || lines),
    (page, append) => {
      const result = applyPage(draft, lines, page, append);
      update(result.fields);
      setLines(result.lines);
    },
  );
  const save = async () => {
    if (!draft.name.trim()) return setError('Enter a recipe name.');
    if (scan && !pages.count) return setError('Choose a page photo first.');
    const ingredients = lines
      .split(/\r?\n/)
      .map((s) => s.trim())
      .filter(Boolean);
    if (ingredients.some((line) => line.length > 160))
      return setError('Use up to 160 characters per ingredient.');
    if (ingredients.length > 150) return setError('Use up to 150 ingredients per recipe.');
    const tags = distinctLabels(types.split(','));
    if (tags.length > 12 || tags.some((t) => t.length > 40))
      return setError('Use up to 12 food types of 40 characters each.');
    let scans: Pick<Recipe, 'scan' | 'additionalScans'>;
    if (
      !(await task(async () => {
        scans = await pages.save();
      }))
    )
      return;
    if (
      await change((d) =>
        put(d.recipes, {
          ...draft,
          ...scans,
          name: draft.name.trim(),
          book: draft.book.trim(),
          page: draft.page.trim(),
          tags: tags.length ? tags : undefined,
          notes: draft.notes?.trim() || undefined,
          ingredients,
          directions: draft.directions.trim(),
        }),
      )
    ) {
      if (recipe) close();
      else replace(<RecipeDetails id={draft.id} day={day} slot={slot} />);
    }
  };
  const remove = () =>
    open(
      <Confirm
        title="Delete recipe?"
        onConfirm={async () => {
          if (await change((d) => removeRecipe(d, draft.id), 'Recipe deleted')) close(3);
        }}
      >
        “{draft.name}” will leave Cookbooks. Planned meals will keep the meal name.
      </Confirm>,
    );
  return (
    <Modal
      title={recipe ? 'Edit recipe' : scan ? 'Add a cookbook page' : 'New recipe'}
      draftChanged={draft !== initial || pages.count !== recipePages(initial).length}
      wide
      onSave={save}
      footer={<FormActions save="Save recipe" onDelete={recipe ? remove : undefined} />}
    >
      {scan && pages.field}
      <TextField
        label="Recipe name"
        required
        value={draft.name}
        maxLength={90}
        onValue={(name) => update({ name })}
      />
      <div class="field-row">
        <TextField
          label="Cookbook"
          value={draft.book}
          maxLength={100}
          onValue={(book) => update({ book })}
        />
        <TextField label="Page" value={draft.page} maxLength={16} onValue={(page) => update({ page })} />
      </div>
      <div class="field-row">
        <TextField
          type="number"
          inputMode="numeric"
          min={1}
          max={999}
          label="Servings"
          value={draft.servings ?? ''}
          onValue={(value) => update({ servings: value ? Number(value) : null })}
        />
        <TextField
          type="number"
          inputMode="numeric"
          min={1}
          max={10080}
          label="Total minutes"
          value={draft.minutes ?? ''}
          onValue={(value) => update({ minutes: value ? Number(value) : null })}
        />
      </div>
      <TextField
        label="Food types"
        maxLength={500}
        placeholder="e.g. Dinner, Soup, Vegetarian"
        value={types}
        onValue={setTypes}
      />
      <div class="rating-picker" role="group" aria-label="Household rating">
        <span>Rating</span>
        {[1, 2, 3, 4, 5].map((n) => (
          <button
            type="button"
            key={n}
            aria-pressed={draft.rating === n}
            aria-label={n + (n === 1 ? ' star' : ' stars')}
            onClick={() => update({ rating: n })}
          >
            {n <= (draft.rating ?? 0) ? '★' : '☆'}
          </button>
        ))}
        {draft.rating && (
          <Button kind="text" onClick={() => update({ rating: undefined })}>
            Clear rating
          </Button>
        )}
      </div>
      <Field label="Ingredients (one per line)">
        <textarea
          rows={4}
          maxLength={24000}
          value={lines}
          onInput={(e) => setLines(e.currentTarget.value)}
        />
      </Field>
      <Field label="Method & notes">
        <textarea
          rows={4}
          maxLength={12000}
          value={draft.directions}
          onInput={(e) => update({ directions: e.currentTarget.value })}
        />
      </Field>
      <Field label="Personal notes">
        <textarea
          rows={2}
          maxLength={4000}
          placeholder="What worked, what to change next time…"
          value={draft.notes ?? ''}
          onInput={(e) => update({ notes: e.currentTarget.value })}
        />
      </Field>
      {!scan && pages.field}
      <div class="food-images" role="group" aria-label="Meal illustration">
        {([null, ...foodImages] as const).map((image) => (
          <button
            key={image ?? 'farm'}
            type="button"
            aria-pressed={draft.image === image}
            aria-label={image ?? 'Farmhouse'}
            onClick={() => update({ image })}
          >
            <img src={image ? foodUrl(image) : 'assets/farm.svg'} alt="" />
          </button>
        ))}
      </div>
    </Modal>
  );
}
