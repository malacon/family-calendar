import { useEffect, useState } from 'preact/hooks';
import type { Recipe } from '../domain/model.ts';
import { useApp } from '../context.ts';
import { Button, Check, Modal, TextField } from '../ui.tsx';

function Timer() {
  const [minutes, setMinutes] = useState('10');
  const [end, start] = useState(0);
  const [now, tick] = useState(Date.now);
  const remaining = Math.max(0, Math.ceil((end - now) / 1000));
  const running = remaining > 0;
  useEffect(() => {
    if (!running) return;
    const timer = window.setInterval(() => tick(Date.now()), 500);
    return () => clearInterval(timer);
  }, [running]);
  const valid = Number.isInteger(Number(minutes)) && Number(minutes) > 0 && Number(minutes) <= 999;
  return (
    <div class="cook-timer">
      {end ? (
        <>
          <strong role="status">
            {remaining
              ? Math.floor(remaining / 60) + ':' + String(remaining % 60).padStart(2, '0')
              : 'Time’s up'}
          </strong>
          <Button kind="quiet" onClick={() => start(0)}>
            Reset timer
          </Button>
        </>
      ) : (
        <>
          <TextField
            label="Timer minutes"
            type="number"
            min={1}
            max={999}
            inputMode="numeric"
            value={minutes}
            onValue={setMinutes}
          />
          <Button
            disabled={!valid}
            kind="quiet"
            onClick={() => {
              tick(Date.now());
              start(Date.now() + Number(minutes) * 60000);
            }}
          >
            Start timer
          </Button>
        </>
      )}
      <small>Visual timer · Keep this cooking view open.</small>
    </div>
  );
}

function Steps({ items, check }: { items: string[]; check?: boolean[] }) {
  const [checked, setChecked] = useState<boolean[]>([]);
  return (
    <div>
      {items.map((text, i) => (
        <div class="task-line" key={i}>
          <Check
            checked={!!checked[i]}
            onChange={(value) =>
              setChecked((previous) => {
                const next = [...previous];
                next[i] = value;
                return next;
              })
            }
          >
            <span>
              {text}
              {check?.[i] && <small> · Check amount</small>}
            </span>
          </Check>
        </div>
      ))}
    </div>
  );
}

export function Cooking({
  recipe,
  ingredients,
  check,
  servings,
  showPage,
}: {
  recipe: Recipe;
  ingredients: string[];
  check: boolean[];
  servings?: number | null;
  showPage: () => void;
}) {
  const { close } = useApp();
  const steps = recipe.directions
    .split(/\r?\n/)
    .map((s) => s.trim())
    .filter(Boolean);
  return (
    <Modal
      wide
      title={recipe.name}
      subtitle={servings ? 'Cooking for ' + servings : 'Cooking'}
      className="cooking"
      footer={
        <>
          {recipe.scan && (
            <Button kind="quiet" icon="book" onClick={showPage}>
              View page
            </Button>
          )}
          <Button kind="primary" onClick={() => close()}>
            Finish cooking
          </Button>
        </>
      }
    >
      <Timer />
      <div class="recipe-layout">
        <div>
          <h3>Ingredients</h3>
          {!recipe.servings && !!ingredients.length && (
            <small>Original servings unknown. Check quantities before cooking.</small>
          )}
          <Steps items={ingredients} check={check} />
        </div>
        <div>
          <h3>Method</h3>
          <Steps items={steps} />
          {recipe.notes && <p class="recipe-notes">{recipe.notes}</p>}
        </div>
      </div>
    </Modal>
  );
}
