import { useState } from 'preact/hooks';
import { newId, type ListItem } from '../domain/model.ts';
import { Icon } from '../icons.tsx';
import type { SharedView } from './protocol.ts';

function GroceryEditor({
  item,
  items,
  save,
  close,
}: {
  item: ListItem;
  items: ListItem[];
  save: (items: ListItem[]) => void;
  close: () => void;
}) {
  const [title, setTitle] = useState(item.title);
  const [quantity, setQuantity] = useState(item.quantity);
  const [group, setGroup] = useState(item.group);
  if (!items.some((i) => i.id === item.id))
    return (
      <>
        <p role="alert">This grocery was removed on another device.</p>
        <button onClick={close}>Back to groceries</button>
      </>
    );
  function submit() {
    // While a form is open another shopper can check off or rename this item.
    // Apply only the fields edited here to the latest list.
    const patch: Partial<ListItem> = {};
    if (title.trim() !== item.title) patch.title = title.trim();
    if (quantity.trim() !== item.quantity) patch.quantity = quantity.trim();
    if (group.trim() !== item.group) patch.group = group.trim();
    save(items.map((i) => (i.id === item.id ? { ...i, ...patch } : i)));
    close();
  }
  return (
    <form
      class="grocery-editor"
      onSubmit={(e) => {
        e.preventDefault();
        submit();
      }}
    >
      <label>
        Item name
        <input required maxLength={160} value={title} onInput={(e) => setTitle(e.currentTarget.value)} />
      </label>
      <label>
        Item quantity
        <input maxLength={32} value={quantity} onInput={(e) => setQuantity(e.currentTarget.value)} />
      </label>
      <label>
        Section
        <input
          maxLength={40}
          list="sections"
          value={group}
          onInput={(e) => setGroup(e.currentTarget.value)}
        />
      </label>
      <datalist id="sections">
        {[...new Set(items.map((i) => i.group).filter(Boolean))].map((s) => (
          <option key={s} value={s} />
        ))}
      </datalist>
      <button disabled={!title.trim()}>Save changes</button>
      <div class="row">
        <button type="button" class="minimal" onClick={close}>
          Cancel
        </button>
        <button
          type="button"
          class="minimal"
          onClick={() => {
            if (confirm('Remove “' + item.title + '” from groceries?')) {
              save(items.filter((i) => i.id !== item.id));
              close();
            }
          }}
        >
          Remove item
        </button>
      </div>
    </form>
  );
}

function sections(items: ListItem[]) {
  const groups = new Map<string, ListItem[]>();
  const checked: ListItem[] = [];
  for (const item of items) {
    if (item.done) {
      checked.push(item);
      continue;
    }
    if (!groups.has(item.group)) groups.set(item.group, []);
    groups.get(item.group)!.push(item);
  }
  const list = [...groups].map(([name, rows]) => ({
    heading: name || (groups.size > 1 ? 'Other' : ''),
    key: 'open-' + name,
    rows,
  }));
  if (checked.length)
    list.push({ heading: 'In the cart · ' + checked.length, key: 'cart', rows: checked });
  return list;
}

export function Shopping({
  view,
  onChange,
  status,
}: {
  view: Pick<SharedView, 'household' | 'person' | 'groceries'>;
  onChange: (items: ListItem[]) => void;
  status: string;
}) {
  const [active, open] = useState<ListItem>();
  const [text, setText] = useState('');
  const [quantity, setQuantity] = useState('');
  const { items, name, note } = view.groceries;
  const left = items.filter((i) => !i.done).length;
  const add = () => {
    if (!text.trim()) return;
    onChange([
      ...items,
      { id: newId(), title: text.trim(), quantity: quantity.trim(), group: '', done: false },
    ]);
    setText('');
    setQuantity('');
  };
  return (
    <section class="shopping">
      <div class="eyebrow">{view.household}</div>
      <h1>{name}</h1>
      <div class="row shopping-info">
        <span>
          {view.person} · {left} left
        </span>
        <span role="status">{status}</span>
      </div>
      {active ? (
        <GroceryEditor item={active} items={items} save={onChange} close={() => open(undefined)} />
      ) : (
        <>
          {note && <p class="note">{note}</p>}
          <form
            class="row"
            onSubmit={(e) => {
              e.preventDefault();
              add();
            }}
          >
            <input
              aria-label="Grocery item"
              placeholder="Add an item"
              required
              maxLength={160}
              value={text}
              onInput={(e) => setText(e.currentTarget.value)}
            />
            <input
              aria-label="Quantity"
              placeholder="Qty"
              maxLength={32}
              value={quantity}
              onInput={(e) => setQuantity(e.currentTarget.value)}
            />
            <button aria-label="Add item" disabled={!text.trim()}>
              <Icon name="plus" />
            </button>
          </form>
          {items.length === 0 && <p>No items yet. Add something for the next trip.</p>}
          {sections(items).map(({ key, heading, rows }) => (
            <div key={key}>
              {heading && <h2>{heading}</h2>}
              {rows.map((item) => (
                <div class="row grocery-row" key={item.id}>
                  <label class="row purchase">
                    <input
                      type="checkbox"
                      checked={item.done}
                      aria-label={item.title}
                      onChange={(e) =>
                        onChange(
                          items.map((row) =>
                            row.id === item.id ? { ...row, done: e.currentTarget.checked } : row,
                          ),
                        )
                      }
                    />
                    <span>{item.title}</span>
                    {item.quantity && <strong>{item.quantity}</strong>}
                  </label>
                  <button
                    type="button"
                    class="minimal"
                    aria-label={'Edit ' + item.title}
                    onClick={() => open(item)}
                  >
                    <Icon name="edit" />
                  </button>
                </div>
              ))}
            </div>
          ))}
        </>
      )}
    </section>
  );
}
