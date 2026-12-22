import { useEffect, useRef, useState } from 'preact/hooks';
import { useApp } from '../context.ts';
import { fmt, type Day } from '../domain/dates.ts';
import {
  foodImages,
  groceryId,
  maxRecipePages,
  newId,
  put,
  type Recipe,
  type Slot,
} from '../domain/model.ts';
import { mealAt, removeRecipe } from '../domain/planner.ts';
import { foodUrl, imageTypes, pictureUrl, preparePicture, saveJpeg } from '../pictures.ts';
import { Button, Confirm, Empty, Field, FormActions, Modal, TextField } from '../ui.tsx';
import { Icon } from '../icons.tsx';
import { Groceries } from './Groceries.tsx';
import { MealEditor } from './Meals.tsx';

type Target = { day: Day; slot: Slot };
type RecipeTarget = Target & { id: string };

function citation(recipe: Recipe) {
  return [recipe.book, recipe.page && 'p. ' + recipe.page].filter(Boolean).join(' · ');
}

export function Library({ day, slot }: Target) {
  const { data, open } = useApp();
  const [query, setQuery] = useState('');
  const recipes = data.recipes.filter((r) =>
    [r.name, r.book, r.page, ...r.ingredients]
      .join(' ')
      .toLowerCase()
      .includes(query.trim().toLowerCase()),
  );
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
        <input
          class="text-input"
          type="search"
          placeholder="Search recipes, books or ingredients"
          aria-label="Search recipes"
          value={query}
          onInput={(e) => setQuery(e.currentTarget.value)}
        />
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
            <span>{r.name}</span>
            <small>{citation(r)}</small>
            <Icon name="next" />
          </button>
        ))}
        {!recipes.length && (
          <Empty icon="book">
            {query ? 'No matching recipes' : 'Add your first recipe or a photo of a cookbook page.'}
          </Empty>
        )}
      </div>
    </Modal>
  );
}

function PageViewer({ recipe, source }: { recipe: Recipe; source?: string }) {
  const [expanded, setExpanded] = useState(false);
  const [missing, setMissing] = useState(false);
  return (
    <Modal
      title={recipe.name || 'Cookbook page'}
      wide
      className="page-viewer"
      subtitle={citation(recipe)}
    >
      {missing ? (
        <p>This page is unavailable. Edit the recipe to add it again.</p>
      ) : (
        <button
          type="button"
          class={expanded ? 'actual-page' : 'fit-page'}
          onClick={() => setExpanded(!expanded)}
          aria-label={expanded ? 'Fit to window' : 'Enlarge page'}
        >
          <img
            src={source ?? pictureUrl(recipe.scan!)}
            alt={'Cookbook page for ' + recipe.name}
            onError={() => setMissing(true)}
          />
        </button>
      )}
    </Modal>
  );
}

export function RecipeDetails({ id, day, slot }: RecipeTarget) {
  const { data, open, close, go } = useApp();
  const recipe = data.recipes.find((r) => r.id === id);
  if (!recipe) return null;
  const planned = mealAt(data, day, slot)?.recipeId === id;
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
          {recipe.ingredients.length > 0 ? (
            <Button kind="quiet" onClick={() => open(<Groceries recipe={recipe} />)}>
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
              View page
            </Button>
          )}
          {planned && (
            <div class="note">
              <strong>Planned {slot.toLowerCase()}</strong>
              {fmt(day)}
            </div>
          )}
        </div>
        <div class="recipe-copy">
          {!!recipe.ingredients.length && (
            <>
              <h3>Ingredients</h3>
              <ul>
                {recipe.ingredients.map((item, index) => (
                  <li key={index}>{item}</li>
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
  const { data, open, close, replace, change, busy, task, setError } = useApp();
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
  const [lines, setLines] = useState(draft.ingredients.join('\n'));
  // A page is an in-memory draft until the user taps Save recipe.
  const [pageDraft, setPageDraft] = useState<{ jpeg: Blob; url: string }>();
  const fileInput = useRef<HTMLInputElement>(null);
  const preview = pageDraft?.url ?? (draft.scan ? pictureUrl(draft.scan) : undefined);
  useEffect(
    () => () => {
      if (pageDraft) URL.revokeObjectURL(pageDraft.url);
    },
    [pageDraft],
  );
  const update = (patch: Partial<Recipe>) => set((old) => ({ ...old, ...patch }));
  const pageField = (
    <div class="page-field">
      <div class="page-chooser">
        <Button kind="quiet" icon="Photos" disabled={busy} onClick={() => fileInput.current?.click()}>
          {preview ? 'Change page' : 'Choose cookbook page'}
        </Button>
        <small>Choose a JPEG, PNG or WebP. Type any ingredients you want to send to Groceries.</small>
        <input
          hidden
          ref={fileInput}
          aria-label="Cookbook page"
          type="file"
          accept={imageTypes}
          disabled={busy}
          onChange={(e) => {
            const file = e.currentTarget.files?.[0];
            e.currentTarget.value = '';
            if (file)
              void task(async () => {
                const jpeg = await preparePicture(file);
                setPageDraft({ jpeg, url: URL.createObjectURL(jpeg) });
              });
          }}
        />
      </div>
      {preview && (
        <div class="page-preview">
          <button
            type="button"
            aria-label="Preview cookbook page"
            onClick={() => open(<PageViewer recipe={draft} source={preview} />)}
          >
            <img src={preview} alt="Cookbook page" />
          </button>
          <Button
            kind="text"
            disabled={busy}
            onClick={() => {
              setPageDraft(undefined);
              update({ scan: null });
            }}
          >
            Remove page
          </Button>
        </div>
      )}
    </div>
  );
  const save = async () => {
    if (!draft.name.trim()) return setError('Enter a recipe name.');
    if (scan && !preview) return setError('Choose a page photo first.');
    const ingredients = lines
      .split(/\r?\n/)
      .map((s) => s.trim())
      .filter(Boolean);
    if (ingredients.some((line) => line.length > 160))
      return setError('Use up to 160 characters per ingredient.');
    if (ingredients.length > 150) return setError('Use up to 150 ingredients per recipe.');
    let attachment = draft.scan;
    if (pageDraft) {
      if (!recipe?.scan && data.recipes.filter((r) => r.scan).length >= maxRecipePages) {
        return setError(
          'Remove a saved page before adding another. Up to ' + maxRecipePages + ' pages can be saved.',
        );
      }
      if (
        !(await task(async () => {
          attachment = await saveJpeg(pageDraft.jpeg);
        }))
      )
        return;
    }
    if (
      await change((d) =>
        put(d.recipes, {
          ...draft,
          scan: attachment,
          name: draft.name.trim(),
          book: draft.book.trim(),
          page: draft.page.trim(),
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
      wide
      onSave={save}
      footer={<FormActions save="Save recipe" onDelete={recipe ? remove : undefined} />}
    >
      {scan && pageField}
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
      {!scan && pageField}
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
