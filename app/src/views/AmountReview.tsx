import { useMemo, useRef, useState, useEffect } from 'preact/hooks';
import { uncertainAmounts } from '../domain/cookbooks.ts';
import '../styles/readings.css';

export function useAmountReview(text: string, mandatory = false) {
  const field = useRef<HTMLTextAreaElement>(null);
  const issues = useMemo(() => uncertainAmounts(text, mandatory), [text, mandatory]);
  const [confirmed, accept] = useState<string>();
  useEffect(() => {
    accept(undefined);
  }, [text]);
  const checked = confirmed === text;
  const needed = mandatory || issues.length > 0;
  const review = needed && (
    <div class="reading-review" role="region" aria-label="Check possible reading errors">
      <strong>{mandatory ? 'Compare with the original' : 'Check these amounts'}</strong>
      {mandatory && (
        <p>
          AI can invent amounts or confuse teaspoons and tablespoons. Check each ingredient, serving
          count, time and step.
        </p>
      )}
      {issues.length > 0 && (
        <p>
          {mandatory
            ? 'Check spoon sizes, unusual amounts and unclear words.'
            : 'A fraction or space may have been misread.'}{' '}
          Tap a line to correct it.
        </p>
      )}
      <div class="reading-lines">
        {issues.map((line) => (
          <button
            type="button"
            key={line.start}
            aria-label={'Check ' + line.text}
            onClick={() => {
              const editor = field.current;
              if (!editor) return;
              editor.focus();
              editor.setSelectionRange(line.start, line.end);
              editor.scrollIntoView({ block: 'nearest' });
            }}
          >
            {line.text}
          </button>
        ))}
      </div>
      <label>
        <input
          type="checkbox"
          checked={checked}
          onChange={(e) => accept(e.currentTarget.checked ? text : undefined)}
        />
        {mandatory
          ? 'I checked the amounts and directions against this page'
          : 'I checked these amounts against the page'}
      </label>
    </div>
  );
  return { field, review, waiting: needed && !checked };
}
