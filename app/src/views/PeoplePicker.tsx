import { useApp } from '../context.ts';
import { palette } from '../domain/model.ts';
import { Check } from '../ui.tsx';

// An empty choice shares with Everyone. A null choice follows the automatic label.
export function PeoplePicker({
  label,
  value,
  onChange,
  automatic,
}: {
  label: string;
  value: string[] | null;
  onChange: (ids: string[] | null) => void;
  automatic?: { name: string; ids: string[] };
}) {
  const { data } = useApp();
  return (
    <div role="group" aria-label={label} class="people-picker">
      <strong>{label}</strong>
      {automatic && (
        <Check checked={value === null} onChange={(on) => onChange(on ? null : [...automatic.ids])}>
          Automatic · {automatic.name}
        </Check>
      )}
      <Check checked={value?.length === 0} onChange={(on) => onChange(on || !automatic ? [] : null)}>
        Everyone
      </Check>
      {data.members.map((member) => (
        <Check
          key={member.id}
          checked={value?.includes(member.id) ?? false}
          onChange={(on) => {
            const next = on
              ? [...(value ?? []), member.id]
              : (value ?? []).filter((id) => id !== member.id);
            onChange(next.length || !automatic ? next : null);
          }}
        >
          <span class="person-dot" style={{ background: palette[member.color] }} />
          {member.name}
        </Check>
      ))}
    </div>
  );
}
