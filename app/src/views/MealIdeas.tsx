import { useEffect, useRef, useState } from 'preact/hooks';
import { useApp } from '../context.ts';
import { chooseMeal, mealChoices } from '../domain/meal-ideas.ts';
import { daysBetween, isDay } from '../domain/dates.ts';
import { recipesForMeal } from '../domain/dishes.ts';
import type { Recipe } from '../domain/model.ts';
import { host } from '../host.ts';
import { Button, Modal, TextField } from '../ui.tsx';

export function MealIdeas({
  when,
  servings,
  pick,
}: {
  when: string;
  servings?: number;
  pick: (id: string) => void;
}) {
  const { data, close } = useApp();
  const [preference, set] = useState('');
  const [suggested, select] = useState<string>();
  const [problem, warn] = useState('');
  const [busy, wait] = useState(false);
  const job = useRef('');
  const date = when.slice(0, 10);
  const recent = new Set(
    data.meals
      .filter((meal) => isDay(date) && Math.abs(daysBetween(meal.day, date)) < 7)
      .flatMap((meal) => recipesForMeal(data, meal).map((r) => r.recipe.id)),
  );
  const choices = mealChoices(data.recipes, preference, servings, recent);
  const suggestion = data.recipes.find((recipe) => recipe.id === suggested);

  useEffect(
    () => () => {
      if (job.current) void host('cancelRecipeHelp', { key: job.current }).catch(() => {});
      job.current = '';
    },
    [],
  );
  async function suggest() {
    const key = (job.current = crypto.randomUUID());
    wait(true);
    select(undefined);
    warn('');
    try {
      const reply = await host('mealIdea', { key, content: choices.request });
      if (job.current === key) select(chooseMeal(choices, reply).id);
    } catch (e) {
      if (job.current === key) warn(e instanceof Error ? e.message : 'Try choosing a recipe below.');
    } finally {
      if (job.current === key) {
        job.current = '';
        wait(false);
      }
    }
  }
  function candidate(recipe: Recipe) {
    const features = [
      recipe.minutes && recipe.minutes + ' min',
      recipe.rating && recipe.rating + ' of 5 stars',
      recipe.servings && 'Serves ' + recipe.servings,
      recipe.book,
      recent.has(recipe.id) ? 'Already planned nearby' : undefined,
    ]
      .filter(Boolean)
      .join(' · ');
    return (
      <div key={recipe.id} class="option-row">
        <span>
          {recipe.name}
          <small>{features}</small>
        </span>
        <Button
          kind="quiet"
          label={'Use recipe · ' + recipe.name}
          onClick={() => {
            pick(recipe.id);
            close();
          }}
        >
          Use recipe
        </Button>
      </div>
    );
  }
  return (
    <Modal title="Suggest a recipe" subtitle="Choose from Cookbooks" protectDraft={false}>
      <TextField
        label="What sounds good?"
        maxLength={200}
        placeholder="Try a quick pasta dish"
        disabled={busy}
        value={preference}
        onValue={(value) => {
          set(value);
          select(undefined);
          warn('');
        }}
      />
      <small>
        Local AI uses this request and a shortlist from Cookbooks on this PC. You’ll review the meal
        before saving.
      </small>
      <Button kind="quiet" disabled={busy} onClick={() => void suggest()}>
        Find with local AI
      </Button>
      {busy && <p role="status">Checking your recipes. You can still pick one below.</p>}
      {problem && <p role="alert">{problem}</p>}
      {suggestion && (
        <section class="profile-box" aria-label="Local AI suggestion">
          <h3>Local AI suggestion</h3>
          {candidate(suggestion)}
        </section>
      )}
      <h3>{suggestion ? 'Other ideas' : 'Ideas from Cookbooks'}</h3>
      {choices.rows
        .filter((r) => r.id !== suggested)
        .slice(0, 4)
        .map(candidate)}
    </Modal>
  );
}
