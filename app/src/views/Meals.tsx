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
import { dishes, recipesForMeal } from '../domain/dishes.ts';
import { DishFields, draftDish, plannedDish } from './DishFields.tsx';
import { defaultTimes, groceryId, slots, type Slot } from '../domain/model.ts';
import { clearMeal, mealAt, mealName, planMeal } from '../domain/planner.ts';
import { foodUrl } from '../pictures.ts';
import { Icon } from '../icons.tsx';
import { Button, Check, Confirm, FormActions, Header, Modal, Segments, Stepper } from '../ui.tsx';
import { DayField, TimeField } from './Pickers.tsx';
import { Library, RecipeChoices, RecipeDetails } from './Recipes.tsx';
import { Groceries } from './Groceries.tsx';

type MealTarget = { day: Day; slot: Slot };

export function MealEditor({ day, slot, recipeId }: MealTarget & { recipeId?: string }) {
  const { data, planner, page, setPlanner, close, open, closeAll, change, setError } = useApp();
  const original = mealAt(data, day, slot);
  const editing = Boolean(original && !recipeId);
  const [date, setDate] = useState(day);
  const [kind, setKind] = useState(slot);
  const [time, setTime] = useState(original?.time ?? defaultTimes[slot]);
  const [keepBoth, setKeepBoth] = useState(true);
  const [rows, setRows] = useState(() =>
    editing && original
      ? dishes(original).map((dish, i) => draftDish(data, i > 0, dish))
      : [draftDish(data, false, undefined, recipeId)],
  );
  const inUse = mealAt(data, date, kind);
  const replacing = inUse && (!editing || day !== date || slot !== kind);
  const swapping = replacing && editing && keepBoth;
  const submit = async () => {
    if (!isDay(date)) return setError('Choose a date.');
    for (const row of rows) {
      if (row.kind === 'Recipe' && !row.id) return setError('Choose a recipe.');
      if (row.kind === 'Leftovers' && !row.from) return setError('Choose a source for the leftovers.');
      if (row.kind.startsWith('Quick') && !row.name.trim()) return setError('Enter a meal name.');
    }
    const [main, ...sides] = rows.map(plannedDish);
    const saved = await change(
      (d) => {
        if (editing) clearMeal(d, day, slot);
        if (swapping && inUse && original) planMeal(d, { ...inUse, day, slot, time: original.time });
        planMeal(d, {
          day: date,
          slot: kind,
          time,
          ...main,
          ...(sides.length ? { sides } : {}),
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
      draftChanged={rows.length !== (editing && original ? dishes(original).length : 1)}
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
      {rows.map((row, index) => (
        <DishFields
          key={row.key}
          row={row}
          index={index}
          when={date + time}
          original={editing ? original : undefined}
          update={(patch) =>
            setRows((old) => old.map((r) => (r.key === row.key ? { ...r, ...patch } : r)))
          }
          remove={() => setRows((old) => old.filter((r) => r.key !== row.key))}
        />
      ))}
      {rows.length < 12 && (
        <Button
          icon="plus"
          kind="quiet"
          onClick={() => setRows((old) => [...old, draftDish(data, true)])}
        >
          Add dish
        </Button>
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
  const recipes = recipesForMeal(data, meal);
  const recipe = recipes[0]?.recipe;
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
    (meal.servings || recipe?.servings) && 'Serves ' + (meal.servings ?? recipe?.servings),
    meal.extra && meal.extra + ' extra',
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
          {recipes.length > 1 ? (
            <Button kind="light" onClick={() => open(<RecipeChoices day={day} slot={slot} />)}>
              Open recipes <Icon name="next" />
            </Button>
          ) : (
            recipe && (
              <Button
                kind="light"
                onClick={() => open(<RecipeDetails id={recipe.id} day={day} slot={slot} />)}
              >
                Open recipe <Icon name="next" />
              </Button>
            )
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
  const selectMeal = (date: Day, mealtime: Slot) => {
    setPlanner({ day: date, slot: mealtime });
    if (!mealAt(data, date, mealtime)) open(<MealEditor day={date} slot={mealtime} />);
  };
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
        <div class="meal-day">
          <section class="panel day-meals" aria-label={'Meals for ' + fmt(day)}>
            <time dateTime={day}>
              {fmt(day, 'dow')}
              <strong>{dayNumber(day)}</strong>
            </time>
            {slots.map((mealtime) => {
              const meal = mealAt(data, day, mealtime);
              return (
                <button
                  type="button"
                  key={mealtime}
                  aria-pressed={slot === mealtime}
                  onClick={() => selectMeal(day, mealtime)}
                >
                  <strong>{mealtime}</strong>
                  {meal ? (
                    <span class="cut">{mealName(data, meal)}</span>
                  ) : (
                    <span class="add-meal">
                      <Icon name="plus" /> Add
                    </span>
                  )}
                </button>
              );
            })}
          </section>
          <MealHero day={day} slot={slot} />
        </div>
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
                onClick={() => selectMeal(date, slot)}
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
                {meal ? (
                  <span class="cut">{mealName(data, meal)}</span>
                ) : (
                  <small>Plan {slot.toLowerCase()}</small>
                )}
              </button>
            );
          })}
        </section>
      </main>
    </>
  );
}
