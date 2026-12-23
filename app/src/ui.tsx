import { createContext, type ComponentChildren, type JSX } from 'preact';
import { useContext, useId, useLayoutEffect, useRef, useState } from 'preact/hooks';
import { useApp, pages } from './context.ts';
import { Icon, type Glyph } from './icons.tsx';
import { host } from './host.ts';
import { followKeyboard } from './keyboard.ts';

type Click = () => void;
type ButtonProps = {
  children?: ComponentChildren;
  onClick?: Click;
  kind?: 'primary' | 'quiet' | 'plain' | 'text' | 'danger' | 'remove' | 'light';
  icon?: Glyph;
  label?: string;
  disabled?: boolean;
  submit?: boolean;
  className?: string;
};

export function Button({
  children,
  kind = 'plain',
  onClick,
  icon,
  label,
  disabled,
  submit,
  className = '',
}: ButtonProps) {
  return (
    <button
      type={submit ? 'submit' : 'button'}
      class={['btn', kind, className, !children && icon ? 'icon-only' : ''].join(' ')}
      onClick={onClick}
      aria-label={label}
      title={label}
      disabled={disabled}
    >
      {icon && <Icon name={icon} />}
      {children}
    </button>
  );
}

export function Nav({ children }: { children?: ComponentChildren }) {
  const { go, page } = useApp();
  return (
    <nav class={'bottom-nav' + (children ? ' has-voice' : '')} aria-label="Main">
      {pages.map((name) => (
        <button
          key={name}
          type="button"
          aria-current={name === page ? 'page' : undefined}
          onClick={() => go(name)}
        >
          <Icon name={name} />
          {name}
        </button>
      ))}
      {children}
    </nav>
  );
}

export function DemoMark({ onClick }: { onClick?: Click }) {
  const { workspace } = useApp();
  if (workspace !== 'demo') return null;
  const text = <span class="demo-mark">Demo{onClick && <Icon name="down" />}</span>;
  return onClick ? (
    <button type="button" class="demo-link" onClick={onClick} aria-label="Demo data settings">
      {text}
    </button>
  ) : (
    text
  );
}

export function Header({
  title,
  subtitle,
  children,
}: {
  title: ComponentChildren;
  subtitle: ComponentChildren;
  children: ComponentChildren;
}) {
  return (
    <header class="page-heading">
      <div class="heading-text">
        <h1>{title}</h1>
        <div class="subtitle">
          <DemoMark />
          {subtitle}
        </div>
      </div>
      <div class="toolbar">{children}</div>
    </header>
  );
}

export function Empty({
  icon,
  children,
  action,
}: {
  icon: Glyph;
  children: ComponentChildren;
  action?: ComponentChildren;
}) {
  return (
    <div class="empty">
      <Icon name={icon} />
      <p>{children}</p>
      {action}
    </div>
  );
}

export function Field({
  children,
  label,
  hint,
  className = '',
}: {
  label: string;
  hint?: string;
  children: ComponentChildren;
  className?: string;
}) {
  return (
    <label class={'field ' + className}>
      <span>{label}</span>
      {children}
      {hint && <small>{hint}</small>}
    </label>
  );
}

type InputProps = JSX.IntrinsicElements['input'];
export function TextField({
  label,
  hint,
  onValue,
  ...props
}: Omit<InputProps, 'onInput'> & {
  label: string;
  hint?: string;
  onValue: (value: string) => void;
}) {
  return (
    <Field label={label} hint={hint}>
      <input type="text" aria-label={label} {...props} onInput={(e) => onValue(e.currentTarget.value)} />
    </Field>
  );
}

export function Choice<T extends string>({
  label,
  value,
  choices,
  onValue,
  required,
}: {
  label: string;
  value: T;
  choices: { value: T; name: string }[];
  onValue: (value: T) => void;
  required?: boolean;
}) {
  return (
    <Field label={label}>
      <select
        aria-label={label}
        value={value}
        required={required}
        onChange={(e) => onValue(e.currentTarget.value as T)}
      >
        {choices.map((item) => (
          <option key={item.value} value={item.value}>
            {item.name}
          </option>
        ))}
      </select>
    </Field>
  );
}

export function Check({
  checked,
  children,
  onChange,
  disabled,
}: {
  checked: boolean;
  children: ComponentChildren;
  onChange: (value: boolean) => void | Promise<boolean>;
  disabled?: boolean;
}) {
  // Hold the tap's visual state while Windows commits the change. If the write
  // fails, the saved value takes over again and the app reports the error.
  const [pending, setPending] = useState<boolean | null>(null);
  const toggle = (next: boolean) => {
    const save = onChange(next);
    if (save) {
      setPending(next);
      void save.finally(() => setPending(null));
    }
  };
  return (
    <label class="check">
      <input
        type="checkbox"
        checked={pending ?? checked}
        disabled={disabled || pending !== null}
        aria-busy={pending !== null}
        onChange={(e) => toggle(e.currentTarget.checked)}
      />
      <span class="checkmark">
        <Icon name="check" />
      </span>
      <span class="check-name">{children}</span>
    </label>
  );
}

export function Segments<T extends string>({
  value,
  options,
  onChange,
  label,
}: {
  value: T;
  options: readonly T[];
  onChange: (value: T) => void;
  label: string;
}) {
  return (
    <div class="segments" role="group" aria-label={label}>
      {options.map((item) => (
        <button type="button" key={item} aria-pressed={item === value} onClick={() => onChange(item)}>
          {item}
        </button>
      ))}
    </div>
  );
}

export function Stepper({
  unit,
  onStep,
  onToday,
  canBack = true,
  canNext = true,
}: {
  unit: string;
  onStep: (direction: -1 | 1) => void;
  onToday: Click;
  canBack?: boolean;
  canNext?: boolean;
}) {
  return (
    <div class="stepper">
      <Button icon="back" label={'Previous ' + unit} onClick={() => onStep(-1)} disabled={!canBack} />
      <Button onClick={onToday}>Today</Button>
      <Button icon="next" label={'Next ' + unit} onClick={() => onStep(1)} disabled={!canNext} />
    </div>
  );
}

export const IsTopDialog = createContext(true);
export const EditContext = createContext<() => void>(() => {});

export function Modal({
  title,
  subtitle,
  children,
  footer,
  onSave,
  onClose,
  wide,
  className = '',
  protectDraft = true,
  draftChanged = false,
}: {
  title: ComponentChildren;
  subtitle?: ComponentChildren;
  children: ComponentChildren;
  footer?: ComponentChildren;
  onSave?: () => void;
  onClose?: Click;
  wide?: boolean;
  className?: string;
  protectDraft?: boolean;
  draftChanged?: boolean;
}) {
  const { error, busy, close, open, setError } = useApp();
  const active = useContext(IsTopDialog);
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const cancel = () => {
    if (busy) return;
    // The footer's Cancel is explicit. Guard the window-style X and Escape
    // against losing a draft while dismissing a picker or the touch keyboard.
    if (ref.current?.dataset.dirty) {
      open(
        <Confirm
          title="Discard changes?"
          action="Discard"
          cancelLabel="Keep editing"
          onConfirm={() => close(2)}
        >
          Your changes haven’t been saved.
        </Confirm>,
      );
    } else (onClose || close)();
  };
  useLayoutEffect(() => {
    const dialog = ref.current!;
    dialog.showModal();
    // Start with the heading visible even in a long recipe or a short window.
    dialog.querySelector('.modal-body')?.scrollTo(0, 0);
    return () => {
      dialog.close();
      if (dialog.dataset.dirty && !document.querySelector('dialog[open][data-dirty]')) {
        void host('editing', { value: false });
      }
    };
  }, []);
  useLayoutEffect(() => (active ? followKeyboard(ref.current!) : undefined), [active]);
  const markEdited = () => {
    if (error) setError('');
    if (onSave && protectDraft && ref.current && !ref.current.dataset.dirty) {
      ref.current.dataset.dirty = 'true';
      void host('editing', { value: true });
    }
  };
  // Changes from buttons or a nested dialog do not always fire form input.
  useLayoutEffect(() => {
    if (draftChanged) markEdited();
  }, [draftChanged]);
  const content = (
    <>
      <header class="modal-header">
        <div>
          <h2 id={titleId}>{title}</h2>
          {subtitle && <div class="modal-subtitle">{subtitle}</div>}
        </div>
        <Button icon="close" label="Close" kind="quiet" onClick={cancel} disabled={busy} />
      </header>
      <div class="modal-body">
        <EditContext.Provider value={markEdited}>{children}</EditContext.Provider>
      </div>
      {active && error && (
        <div role="alert" class="error-row">
          {error}
        </div>
      )}
      {footer && <footer class="modal-footer">{footer}</footer>}
    </>
  );
  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      class={'modal ' + (wide ? 'wide ' : '') + className}
      onKeyDown={(event) => {
        // At a tab boundary WebView2 can return focus to its Windows host.
        // Keep both directions within this dialog until the user closes it.
        if (event.key !== 'Tab') return;
        const nodes = Array.from(
          event.currentTarget.querySelectorAll<HTMLElement>(
            'button, input, textarea, select, a[href], [tabindex]',
          ),
        ).filter((el) => el.tabIndex >= 0 && !el.matches(':disabled') && el.getClientRects().length);
        const edge = event.shiftKey ? nodes[0] : nodes.at(-1);
        if (event.target === edge) {
          event.preventDefault();
          (event.shiftKey ? nodes.at(-1) : nodes[0])?.focus();
        }
      }}
      onCancel={(e) => {
        e.preventDefault();
        cancel();
      }}
    >
      {onSave ? (
        <form
          class="modal-inner"
          autoComplete="off"
          onInput={markEdited}
          onClick={(e) => {
            if ((e.target as Element).closest('button[aria-pressed]')) markEdited();
          }}
          onSubmit={(e) => {
            e.preventDefault();
            if (!busy) onSave();
          }}
        >
          {content}
        </form>
      ) : (
        <div class="modal-inner">{content}</div>
      )}
    </dialog>
  );
}

export function FormActions({
  save = 'Save',
  onDelete,
  cancel,
  disabled,
  children,
}: {
  save?: string;
  onDelete?: Click;
  cancel?: Click;
  disabled?: boolean;
  children?: ComponentChildren;
}) {
  const { busy, close } = useApp();
  return (
    <>
      {onDelete && (
        <Button kind="remove" label="Delete" icon="trash" onClick={onDelete} disabled={busy} />
      )}
      {children}
      <span class="push" />
      <Button kind="quiet" onClick={cancel || (() => close())} disabled={busy}>
        Cancel
      </Button>
      <Button kind="primary" submit disabled={busy || disabled}>
        {save}
      </Button>
    </>
  );
}

export function Confirm({
  title,
  children,
  action = 'Delete',
  cancelLabel = 'Cancel',
  destructive = true,
  onConfirm,
  onCancel,
}: {
  title: string;
  children: ComponentChildren;
  action?: string;
  destructive?: boolean;
  onConfirm: Click;
  onCancel?: Click;
  cancelLabel?: string;
}) {
  const { close, busy } = useApp();
  const cancel = onCancel || (() => close());
  return (
    <Modal
      title={title}
      onClose={cancel}
      className="confirm"
      footer={
        <>
          <span class="push" />
          <Button kind="quiet" onClick={cancel} disabled={busy}>
            {cancelLabel}
          </Button>
          <Button kind={destructive ? 'danger' : 'primary'} onClick={onConfirm} disabled={busy}>
            {action}
          </Button>
        </>
      }
    >
      <div class="confirmation-copy">{children}</div>
    </Modal>
  );
}
