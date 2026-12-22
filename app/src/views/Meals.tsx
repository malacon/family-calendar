import { useState } from 'preact/hooks';
import { useApp } from '../context.ts';
import { useSwipe } from '../swipe.ts';
import {
  addDays,
  clock,
  dayNumber,
  fmt,
  isDay,
  rangeLabel,
  relativeDay,
  weekDays,
  type Day,
} from '../domain/dates.ts';
import { defaultTimes, groceryId, slots, type Slot } from '../domain/model.ts';
import { clearMeal, mealAt, mealName, planMeal } from '../domain/planner.ts';
import { foodUrl } from '../pictures.ts';
import { Icon } from '../icons.tsx';
import {
  Button,
  Check,
  Choice,
  Confirm,
  FormActions,
  Header,
  Modal,
  Segments,
  Stepper,
  TextField,
} from '../ui.tsx';
import { DayField, TimeField } from './Pickers.tsx';
import { Library, RecipeDetails } from './Recipes.tsx';
import { Groceries } from './Groceries.tsx';

type MealTarget = { day: Day; slot: Slot };

export function MealEditor({ day, slot, recipeId }: MealTarget & { recipeId?: string }) {
  const { data, planner, page, setPlanner, close, open, closeAll, change, setError } = useApp();
  const original = mealAt(data, day, slot);
  const editing = Boolean(original && !recipeId);
  const [date, setDate] = useState(day);
  const [kind, setKind] = useState(slot);
  const [time, setTime] = useState(original?.time ?? defaultTimes[slot]);
  const [name, setName] = useState(original?.title ?? '');
  const [keepBoth, setKeepBoth] = useState(true);
  const [recipe, setRecipe] = useState(recipeId ?? original?.recipeId ?? '');
  const [mode, setMode] = useState<'Recipe' | 'Quick meal'>(
    recipe || (!original && data.recipes.length) ? 'Recipe' : 'Quick meal',
  );
  const selected = data.recipes.find((r) => r.id === recipe);
  const inUse = mealAt(data, date, kind);
  const replacing = inUse && (!editing || day !== date || slot !== kind);
  const swapping = replacing && editing && keepBoth;
  const submit = async () => {
    if (!isDay(date)) return setError('Choose a date.');
    if (mode === 'Recipe' && !selected) return setError('Choose a recipe.');
    if (mode === 'Quick meal' && !name.trim()) return setError('Enter a meal name.');
    const saved = await change(
      (d) => {
        if (editing) clearMeal(d, day, slot);
        if (swapping && inUse && original) planMeal(d, { ...inUse, day, slot, time: original.time });
        planMeal(d, {
          day: date,
          slot: kind,
          time,
          recipeId: mode === 'Recipe' ? recipe : null,
          title: mode === 'Quick meal' ? name.trim() : '',
        });
      },
      swapping ? 'Meals swapped' : 'Meal planned',
    );
    if (saved) {
      if (page === 'Meals') setPlanner({ ...planner, day: date, slot: kind });
      closeAll();
    }
  };
  const remove = () =>
    open(
      <Confirm
        title="Remove this meal?"
        action="Remove meal"
        onConfirm={async () => {
          if (await change((d) => clearMeal(d, day, slot), 'Meal removed')) close(2);
        }}
      >
        Remove {original && mealName(data, original)} from {fmt(day)}? Any saved recipe will stay in
        Cookbooks.
      </Confirm>,
    );
  return (
    <Modal
      title={editing ? 'Change meal' : 'Plan a meal'}
      onSave={submit}
      footer={
        <FormActions
          onDelete={editing ? remove : undefined}
          save={
            swapping ? 'Swap meals' : replacing ? 'Replace meal' : editing ? 'Save changes' : 'Plan meal'
          }
        />
      }
    >
      <div class="field-row">
        <DayField value={date} onValue={setDate} />
        <TimeField label="Time" value={time} required onValue={setTime} />
      </div>
      <Segments<Slot>
        label="Mealtime"
        options={slots}
        value={kind}
        onChange={(value) => {
          if (value === kind) return;
          setKind(value);
          setTime(mealAt(data, date, value)?.time ?? defaultTimes[value]);
        }}
      />
      {data.recipes.length > 0 && (
        <Segments<'Recipe' | 'Quick meal'>
          options={['Recipe', 'Quick meal']}
          label="Meal type"
          value={mode}
          onChange={setMode}
        />
      )}
      {mode === 'Recipe' ? (
        <Choice
          label="Recipe"
          value={recipe}
          required
          choices={[
            { value: '', name: 'Choose from Cookbooks' },
            ...data.recipes.map((r) => ({ value: r.id, name: r.name })),
          ]}
          onValue={setRecipe}
        />
      ) : (
        <TextField
          label="Meal name"
          placeholder="e.g. Breakfast for dinner"
          required
          maxLength={90}
          value={name}
          onValue={setName}
        />
      )}
      {selected && mode === 'Recipe' && (selected.book || selected.page) && (
        <small>
          {[selected.book, selected.page && 'p. ' + selected.page].filter(Boolean).join(' · ')}
        </small>
      )}
      {replacing && editing && (
        <Check checked={keepBoth} onChange={setKeepBoth}>
          Swap meals to keep both
        </Check>
      )}
      {replacing && (
        <div class="note">
          {swapping ? (
            <>
              Move <b>{mealName(data, inUse)}</b> to {slot.toLowerCase()} on {fmt(day)}.
            </>
          ) : (
            <>
              This will replace <b>{mealName(data, inUse)}</b> for {kind.toLowerCase()} on {fmt(date)}.
            </>
          )}
        </div>
      )}
    </Modal>
  );
}

function MealHero({ day, slot }: MealTarget) {
  const { data, today, open, go } = useApp();
  const meal = mealAt(data, day, slot);
  const recipe = data.recipes.find((r) => r.id === meal?.recipeId);
  const edit = () => open(<MealEditor day={day} slot={slot} />);
  if (!meal)
    return (
      <section class="panel meal-hero no-plan">
        <img src="assets/farm.svg" class="farm" alt="" />
        <div>
          <small>
            {fmt(day, 'full')} · {slot}
          </small>
          <h2>What’s on the menu?</h2>
          <Button kind="primary" icon="plus" onClick={edit}>
            Plan a meal
          </Button>
        </div>
      </section>
    );
  const name = mealName(data, meal);
  const when = day === today && slot === 'Dinner' ? 'Tonight' : relativeDay(day, today);
  const meta = [
    recipe?.servings && 'Serves ' + recipe.servings,
    recipe?.minutes && recipe.minutes + ' min',
  ].filter(Boolean);
  return (
    <section
      class={'panel meal-hero ' + (recipe?.image ? 'with-image' : 'illustrated')}
      aria-label="Selected meal"
    >
      {recipe?.image ? (
        <img class="hero-photo" src={foodUrl(recipe.image)} alt="" />
      ) : (
        <img class="farm" src="assets/farm.svg" alt="" />
      )}
      <div class="hero-shade">
        <span>
          {when} · {clock(meal.time, data.preferences.use24h)}
        </span>
        <h2>{name}</h2>
        {!!meta.length && <p>{meta.join('  ·  ')}</p>}
        <div class="hero-actions">
          {recipe && (
            <Button
              kind="light"
              onClick={() => open(<RecipeDetails id={recipe.id} day={day} slot={slot} />)}
            >
              Open recipe <Icon name="next" />
            </Button>
          )}
          <Button kind="light" onClick={() => go('Lists', { listId: groceryId })}>
            Groceries <Icon name="next" />
          </Button>
        </div>
      </div>
      <Button kind="light" icon="edit" className="change-meal" onClick={edit}>
        Change meal
      </Button>
    </section>
  );
}

export function Meals() {
  const { data, today, planner, open, setPlanner } = useApp();
  const { day, slot } = planner;
  const week = weekDays(day, data.preferences.weekStart);
  const step = (n: -1 | 1) => {
    const next = addDays(day, n * 7);
    if (isDay(next)) setPlanner({ ...planner, day: next });
  };
  const swipe = useSwipe(step);
  const caption = week.includes(today) ? ' this week' : ' plan';
  return (
    <>
      <Header
        title={
          <label class="meal-title">
            <span>
              {slot}
              {caption}
            </span>
            <Icon name="down" />
            <select
              aria-label="Meal to plan"
              value={slot}
              onChange={(e) => setPlanner({ day, slot: e.currentTarget.value as Slot })}
            >
              {slots.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
          </label>
        }
        subtitle={rangeLabel(week[0], week[6], week[0].slice(0, 4) !== today.slice(0, 4))}
      >
        <Stepper
          unit="week"
          onStep={step}
          onToday={() => setPlanner({ ...planner, day: today })}
          canBack={isDay(addDays(day, -7))}
          canNext={isDay(addDays(day, 7))}
        />
        <Button
          label="Weekly groceries"
          icon="basket"
          className="week-shop"
          onClick={() => open(<Groceries week={week} />)}
        >
          <span>Weekly groceries</span>
        </Button>
        <Button kind="primary" onClick={() => open(<Library day={day} slot={slot} />)}>
          Cookbooks <Icon name="next" />
        </Button>
      </Header>
      <main class="meals-grid">
        <MealHero day={day} slot={slot} />
        <section class="panel meal-week swipe" aria-label={slot + ' plan'} {...swipe}>
          {week.map((date) => {
            const meal = mealAt(data, date, slot);
            const recipe = data.recipes.find((r) => r.id === meal?.recipeId);
            return (
              <button
                key={date}
                type="button"
                class="meal-row"
                disabled={!isDay(date)}
                aria-pressed={day === date}
                onClick={() => {
                  setPlanner({ day: date, slot });
                  if (!meal) open(<MealEditor day={date} slot={slot} />);
                }}
              >
                <time>
                  {fmt(date, 'dow')} {dayNumber(date)}
                </time>
                {recipe?.image ? (
                  <img src={foodUrl(recipe.image)} alt="" />
                ) : (
                  <span class="dish-icon">
                    <Icon name={meal ? 'bowl' : 'plus'} />
                  </span>
                )}
                {meal ? <span class="cut">{mealName(data, meal)}</span> : <small>Plan a meal</small>}
              </button>
            );
          })}
        </section>
      </main>
    </>
  );
}
