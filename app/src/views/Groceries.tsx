import { useState } from 'preact/hooks';
import { useApp } from '../context.ts';
import { addDays, isDay, rangeLabel, type Day } from '../domain/dates.ts';
import { groceryId, slots, type Recipe } from '../domain/model.ts';
import { ingredientLines, type IngredientLine } from '../domain/ingredients.ts';
import {
  addShopping,
  defaultStaples,
  reviewShopping,
  shoppingTrip,
  type TripDates,
} from '../domain/shopping.ts';
import { Button, Check, Choice, Empty, Field, FormActions, Modal } from '../ui.tsx';
import { DayField } from './Pickers.tsx';

type Selection =
  | { recipe: Recipe; portions?: number; week?: never }
  | { recipe?: never; portions?: never; week: Day[] };

function Amounts({ line }: { line: IngredientLine }) {
  return (
    <Modal title={line.name} subtitle="How much to buy">
      {line.sources.map((source, i) => (
        <div class="ingredient-source" key={i}>
          <strong>{source.recipe}</strong>
          {source.when && <small>{source.when}</small>}
          <p>
            {source.original}
            {source.scaled !== source.original && ' → ' + source.scaled}
          </p>
        </div>
      ))}
      <div class="note">
        {line.review
          ? 'Amount left as written. Check the recipe before buying.'
          : 'Combined amount · ' + line.name}
      </div>
    </Modal>
  );
}

function Staples() {
  const { data, setError, change, close } = useApp();
  const initial = (data.staples ?? defaultStaples).join('\n');
  const [text, setText] = useState(initial);
  async function save() {
    const staples = [
      ...new Set(
        text
          .split(/\r?\n/)
          .map((s) => s.trim().toLowerCase())
          .filter(Boolean),
      ),
    ];
    if (staples.length > 500 || staples.some((s) => s.length > 160))
      return setError('Use up to 500 staples, each up to 160 characters.');
    if (
      await change((d) => {
        d.staples = staples;
      })
    )
      close();
  }
  return (
    <Modal
      title="Check the pantry"
      draftChanged={text !== initial}
      onSave={save}
      footer={<FormActions save="Save staples" />}
    >
      <p>
        Leave these ingredients unchecked on each trip until you decide to buy them. Use the name without
        the amount.
      </p>
      <Field label="Staples (one per line)">
        <textarea rows={8} value={text} onInput={(e) => setText(e.currentTarget.value)} />
      </Field>
      <Button kind="text" onClick={() => setText(defaultStaples.join('\n'))}>
        Use common staples
      </Button>
    </Modal>
  );
}

function TripControls({
  week,
  dates,
  update,
}: {
  week: Day[];
  dates: TripDates;
  update: (d: TripDates) => void;
}) {
  const { today } = useApp();
  const [custom, setCustom] = useState(false);
  return (
    <div class="trip-controls">
      <div class="trip-shortcuts">
        {[3, 5, 7].map((n) => (
          <Button
            key={n}
            kind="quiet"
            onClick={() => {
              update({ ...dates, start: today, end: addDays(today, n - 1) });
              setCustom(true);
            }}
          >
            Next {n} days
          </Button>
        ))}
        <Button kind="text" onClick={() => setCustom(!custom)}>
          {custom ? 'Hide dates' : 'Dates & meals'}
        </Button>
      </div>
      {custom && (
        <>
          <div class="field-row">
            <DayField
              label="Start date"
              value={dates.start}
              onValue={(start) => update({ ...dates, start })}
            />
            <DayField
              label="Through date"
              min={dates.start}
              value={dates.end}
              onValue={(end) => update({ ...dates, end })}
            />
          </div>
          <Choice
            label="First meal on the start date"
            value={dates.from}
            choices={slots.map((value) => ({ name: value, value }))}
            onValue={(from) => update({ ...dates, from })}
          />
          <div class="trip-shortcuts">
            {slots.map((slot) => (
              <Check
                key={slot}
                checked={dates.slots.includes(slot)}
                onChange={(on) =>
                  update({
                    ...dates,
                    slots: on ? [...dates.slots, slot] : dates.slots.filter((s) => s !== slot),
                  })
                }
              >
                {slot}
              </Check>
            ))}
            <Button
              kind="text"
              onClick={() => update({ start: week[0], end: week[6], from: 'Breakfast', slots })}
            >
              Reset to week
            </Button>
          </div>
        </>
      )}
    </div>
  );
}

export function Groceries({ recipe, week, portions }: Selection) {
  const { data, change, go, open } = useApp();
  const list = data.lists.find((l) => l.id === groceryId)!;
  const [dates, setDates] = useState<TripDates>({
    start: week?.[0] ?? '',
    end: week?.[6] ?? '',
    from: 'Breakfast',
    slots,
  });
  const [choices, setChoices] = useState<Record<number, boolean>>({});
  const [automatic, setAutomatic] = useState(true);
  const valid = isDay(dates.start) && isDay(dates.end) && dates.start <= dates.end;
  const trip = week ? shoppingTrip(data, dates) : undefined;
  // A literal line and a scaled total can have the same text. Keep their
  // checkboxes independent. Changing the date or meal selection resets choices.
  const lines = reviewShopping(data, recipe ? ingredientLines([{ recipe, portions }]) : trip!.lines).map(
    (line, index) => ({ ...line, index }),
  );
  const selectable = lines.filter((l) => !l.present);
  const needsCheck = (l: IngredientLine) => l.review && /\p{N}/u.test(l.name);
  const selected = selectable.filter(
    (l) => choices[l.index] ?? (automatic && !l.staple && !needsCheck(l) && (!l.existing || l.reopen)),
  );
  const openList = () => go('Lists', { listId: groceryId });
  const add = async () => {
    if (
      selected.length &&
      (await change((d) => addShopping(d, selected), selected.length + ' added to ' + list.name))
    )
      openList();
  };
  const empty = !valid
    ? 'Choose a valid start and end date.'
    : !dates.slots.length
      ? 'Choose at least one mealtime.'
      : trip?.leftovers
        ? 'These meals use leftovers. Their ingredients belong to the original cooking day.'
        : trip?.meals.length
          ? 'These meals have no ingredient lists yet. Add ingredients in Cookbooks to use them here.'
          : 'Plan a meal with a recipe to see its ingredients here.';
  return (
    <Modal
      wide={!!week}
      className="grocery-review"
      title={week ? 'Weekly groceries' : 'Add to ' + list.name}
      subtitle={
        recipe
          ? recipe.name
          : valid
            ? rangeLabel(dates.start, dates.end, true) +
              ' · ' +
              slots.filter((s) => dates.slots.includes(s)).join(', ')
            : 'Shopping trip'
      }
      protectDraft={false}
      onSave={add}
      footer={
        lines.length ? (
          <FormActions save={'Add selected (' + selected.length + ')'} disabled={!selected.length} />
        ) : undefined
      }
    >
      {week && (
        <TripControls
          week={week}
          dates={dates}
          update={(value) => {
            setDates(value);
            setChoices({});
            setAutomatic(true);
          }}
        />
      )}
      {lines.length > 0 && (
        <>
          <div class="grocery-summary">
            <p>
              {trip && trip.count + (trip.count === 1 ? ' recipe · ' : ' recipes · ')}Check the amounts
              and any staples before buying.
            </p>
            {!!selectable.length && (
              <Button
                kind="text"
                onClick={() => {
                  setAutomatic(false);
                  setChoices(
                    selected.length ? {} : Object.fromEntries(selectable.map((l) => [l.index, true])),
                  );
                }}
              >
                {selected.length ? 'Clear selection' : 'Select all'}
              </Button>
            )}
          </div>
          <div>
            {lines.map((line) => {
              const { name, sources, present, staple, existing, reopen } = line;
              return (
                <div class="task-line" key={line.index}>
                  <Check
                    disabled={present}
                    checked={present || selected.includes(line)}
                    onChange={(on) => setChoices((old) => ({ ...old, [line.index]: on }))}
                  >
                    <span>
                      {name}
                      {week && (
                        <small class="grocery-sources">
                          {sources.length > 1 && sources.length + ' meals · '}
                          {[...new Set(sources.map((s) => s.recipe))].join(', ')}
                        </small>
                      )}
                      {!present && staple && (
                        <small class="grocery-sources">Have it at home? Select to buy.</small>
                      )}
                      {needsCheck(line) && (
                        <small class="grocery-sources">Check amount · Left as written</small>
                      )}
                      {existing && !present && (
                        <small class="grocery-sources">
                          {reopen
                            ? 'Reopen checked item'
                            : 'Already listed · ' +
                              (existing.quantity || 'No quantity') +
                              ' · Select to add separately'}
                        </small>
                      )}
                    </span>
                    {present && <small>On list</small>}
                  </Check>
                  <Button
                    kind="text"
                    label={'Check amount for ' + name}
                    icon="next"
                    onClick={() => open(<Amounts line={line} />)}
                  />
                </div>
              );
            })}
          </div>
        </>
      )}
      {!lines.length && <Empty icon="basket">{empty}</Empty>}
      <div class="trip-shortcuts">
        <Button kind="text" onClick={() => open(<Staples />)}>
          Edit staples
        </Button>
        <Button kind="text" onClick={openList}>
          View grocery list
        </Button>
      </div>
    </Modal>
  );
}
