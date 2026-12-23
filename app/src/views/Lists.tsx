import { useLayoutEffect, useRef, useState } from 'preact/hooks';
import { QrCode } from './QrCode.tsx';
import { useApp } from '../context.ts';
import { groceryId, newId, put, without, type ListItem, type SharedList } from '../domain/model.ts';
import { addListItems, reviewListItems } from '../domain/planner.ts';
import { Button, Check, Confirm, Empty, Field, FormActions, Header, Modal, TextField } from '../ui.tsx';

function ListEditor({ list }: { list?: SharedList }) {
  const { data, open, change, close, setList, setError } = useApp();
  const [name, setName] = useState(list?.name ?? '');
  const [note, setNote] = useState(list?.note ?? '');
  const save = async () => {
    if (!name.trim()) return setError('Enter a list name.');
    if (
      data.lists.some((l) => l.id !== list?.id && l.name.toLowerCase() === name.trim().toLowerCase())
    ) {
      return setError('A list with that name already exists.');
    }
    const id = list?.id || newId();
    if (
      await change((d) =>
        put(d.lists, {
          id,
          name: name.trim(),
          note: note.trim(),
          items: d.lists.find((l) => l.id === id)?.items ?? [],
        }),
      )
    ) {
      setList(id);
      close();
    }
  };
  const remove = () =>
    open(
      <Confirm
        title="Delete this list?"
        onConfirm={async () => {
          if (
            await change((d) => {
              d.lists = without(d.lists, list!.id);
            }, 'List deleted')
          ) {
            setList(groceryId);
            close(2);
          }
        }}
      >
        “{list!.name}” and all its items will be removed.
      </Confirm>,
    );
  return (
    <Modal
      title={list ? 'Edit list' : 'New list'}
      onSave={save}
      footer={
        <FormActions
          onDelete={list && list.id !== groceryId ? remove : undefined}
          save={list ? 'Save' : 'Create list'}
        />
      }
    >
      <TextField
        label="List name"
        value={name}
        required
        maxLength={40}
        onValue={setName}
        hint={list?.id === groceryId ? 'Recipes add ingredients to this list.' : undefined}
      />
      <Field label="Family note (optional)">
        <textarea
          rows={4}
          maxLength={400}
          value={note}
          onInput={(e) => setNote(e.currentTarget.value)}
        />
      </Field>
    </Modal>
  );
}

function SeveralItems({ list, section }: { list: SharedList; section: string }) {
  const { change, close } = useApp();
  const [text, setText] = useState('');
  const [group, setGroup] = useState(section);
  const lines = text.split(/\r?\n/);
  const { add, reopen, present } = reviewListItems(list, lines);
  const count = add.length + reopen.size;
  const longLine = lines.findIndex((line) => line.trim().length > 160);
  const message = [
    add.length + ' new',
    reopen.size ? reopen.size + ' to uncheck' : '',
    present ? present + ' already on the list' : '',
  ]
    .filter(Boolean)
    .join(' · ');
  const save = async () => {
    if (!count || longLine >= 0) return;
    if (
      await change(
        (d) =>
          addListItems(
            d.lists.find((l) => l.id === list.id)!,
            lines,
            group.trim(),
          ),
        count + (count === 1 ? ' item added' : ' items added'),
      )
    )
      close(2);
  };
  return (
    <Modal
      title="Add several items"
      subtitle={list.name}
      onSave={save}
      footer={
        <FormActions
          save={'Add ' + count + (count === 1 ? ' item' : ' items')}
          disabled={!count || longLine >= 0}
        />
      }
    >
      <Field label="Items, one per line">
        <textarea
          rows={5}
          placeholder="Type or paste a list"
          value={text}
          onInput={(e) => setText(e.currentTarget.value)}
        />
      </Field>
      <small role="status">
        {longLine >= 0 ? 'Shorten line ' + (longLine + 1) + ' to 160 characters or less.' : message}
      </small>
      <TextField
        label="Section for new items (optional)"
        value={group}
        maxLength={40}
        onValue={setGroup}
      />
      <small>Repeated lines count once. Matching items keep their quantity and section.</small>
    </Modal>
  );
}

function ItemEditor({ list, item }: { list: SharedList; item?: ListItem }) {
  const { change, close, open, setError } = useApp();
  const [title, setTitle] = useState(item?.title ?? '');
  const [quantity, setQuantity] = useState(item?.quantity ?? '');
  const [group, setGroup] = useState(item?.group ?? '');
  const groups = [...new Set(list.items.map((i) => i.group).filter(Boolean))];
  const save = async () => {
    if (!title.trim()) return setError('Enter an item.');
    if (
      await change(
        (d) => {
          const items = d.lists.find((l) => l.id === list.id)!.items;
          const changes = { title: title.trim(), quantity: quantity.trim(), group: group.trim() };
          if (!item) {
            items.push({ id: newId(), ...changes, done: false });
            return;
          }
          const current = items.find((i) => i.id === item.id);
          if (!current) throw Error('This item was removed. Close the editor and check the list.');
          for (const key of ['title', 'quantity', 'group'] as const) {
            if (changes[key] !== item[key]) current[key] = changes[key];
          }
        },
        item ? 'Item updated' : 'Item added',
      )
    )
      close();
  };
  const remove = () =>
    open(
      <Confirm
        title="Remove item?"
        onConfirm={async () => {
          if (
            await change((d) => {
              const selected = d.lists.find((l) => l.id === list.id)!;
              selected.items = without(selected.items, item!.id);
            }, 'Item removed')
          )
            close(2);
        }}
      >
        “{item!.title}” will be removed from {list.name}.
      </Confirm>,
    );
  return (
    <Modal
      title={item ? 'Edit item' : 'New item'}
      subtitle={list.name}
      onSave={save}
      footer={
        <FormActions save={item ? 'Save changes' : 'Add item'} onDelete={item ? remove : undefined}>
          {!item && !title && !quantity && (
            <Button kind="text" onClick={() => open(<SeveralItems list={list} section={group} />)}>
              Add several
            </Button>
          )}
        </FormActions>
      }
    >
      <TextField label="Item" required maxLength={160} value={title} onValue={setTitle} />
      <div class="field-row">
        <TextField
          label="Quantity (optional)"
          value={quantity}
          maxLength={32}
          placeholder="e.g. 2 lb"
          onValue={setQuantity}
        />
        <TextField
          label="Section (optional)"
          list="sections"
          maxLength={40}
          value={group}
          onValue={setGroup}
        />
      </div>
      {groups.length > 0 && (
        <datalist id="sections">
          {groups.map((g) => (
            <option key={g} value={g} />
          ))}
        </datalist>
      )}
    </Modal>
  );
}

function ListLine({ list, item }: { list: SharedList; item: ListItem }) {
  const { busy, change, open } = useApp();
  return (
    <div class="task-line">
      <Check
        checked={item.done}
        disabled={busy}
        onChange={(done) =>
          change((d) => {
            const selected = d.lists.find((l) => l.id === list.id)!;
            selected.items.find((i) => i.id === item.id)!.done = done;
          })
        }
      >
        <span>{item.title}</span>
        {item.quantity && <small>{item.quantity}</small>}
      </Check>
      <Button
        icon="edit"
        label={'Edit ' + item.title}
        kind="text"
        onClick={() => open(<ItemEditor list={list} item={item} />)}
      />
    </div>
  );
}

function GroupedItems({ list }: { list: SharedList }) {
  const groups = new Map<string, ListItem[]>();
  for (const item of list.items) {
    if (!groups.has(item.group)) groups.set(item.group, []);
    groups.get(item.group)!.push(item);
  }
  const entries = Array.from(groups);
  // Keep the reading order down a column, like a handwritten list.
  if (entries.length === 1 && !entries[0][0] && list.items.length > 5) {
    const mid = Math.ceil(list.items.length / 2);
    entries.splice(0, 1, ['', list.items.slice(0, mid)], ['', list.items.slice(mid)]);
  }
  return (
    <div class={'grouped-items ' + (entries.length === 1 ? 'single' : '')}>
      {entries.map(([name, items], index) => (
        <section key={name || index}>
          {(name || groups.size > 1) && <h3>{name || 'Other'}</h3>}
          {items.map((item) => (
            <ListLine key={item.id} list={list} item={item} />
          ))}
        </section>
      ))}
    </div>
  );
}

function shoppingCodes(items: ListItem[]) {
  const encode = new TextEncoder();
  const pages: string[] = [];
  let current = '';
  for (const item of items) {
    if (item.done) continue;
    const line =
      '\n- ' + [item.title, item.quantity, item.group].filter(Boolean).join(' · ').replace(/\s+/g, ' ');
    if (current && encode.encode(current + line).length > 240) {
      pages.push(current);
      current = '';
    }
    current += line;
  }
  if (current) pages.push(current);
  return pages.map(
    (content, index) =>
      'Groceries' + (pages.length > 1 ? ' (' + (index + 1) + ' of ' + pages.length + ')' : '') + content,
  );
}

function ShoppingCopy({ list }: { list: SharedList }) {
  // Freeze the snapshot while someone is scanning multiple pages.
  const [pages] = useState(() => shoppingCodes(list.items));
  const [page, turn] = useState(0);
  const code = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    // The shopper may have scrolled down to read the previous page's text.
    code.current?.scrollIntoView({ block: 'start' });
  }, [page]);
  return (
    <Modal
      title="Take groceries with me"
      wide
      subtitle="Static copy · Unchecked groceries only"
      footer={
        pages.length > 1 ? (
          <div class="backup-actions">
            <Button kind="quiet" disabled={page === 0} onClick={() => turn(page - 1)}>
              Previous code
            </Button>
            <strong aria-live="polite" aria-atomic="true">
              {page + 1} of {pages.length}
            </strong>
            <Button kind="primary" disabled={page === pages.length - 1} onClick={() => turn(page + 1)}>
              Next code
            </Button>
          </div>
        ) : undefined
      }
    >
      <div class="shopping-copy" ref={code}>
        <QrCode label="Shopping list code" value={pages[page]} />
        <div>
          <h3>{pages.length > 1 ? 'Scan each code in order' : 'Scan to copy your list'}</h3>
          <p>
            This code contains plain text. Use a QR reader that lets you copy text, then paste it into
            your notes. Skip any web search.
          </p>
          <small>
            For a list that updates as you shop, pair your phone in Settings → Phones → Phone companion.
          </small>
        </div>
      </div>
      <div class="shopping-text" role="region" aria-label="Shopping list text" tabIndex={0}>
        {pages[page]}
      </div>
    </Modal>
  );
}

export function Lists() {
  const { data, listId, change, open, close, setList, busy } = useApp();
  const list = data.lists.find((l) => l.id === listId) ?? data.lists[0];
  const count = list.items.filter((i) => !i.done).length;
  const checked = list.items.length - count;
  const add = () => open(<ItemEditor list={list} />);
  const clear = () =>
    open(
      <Confirm
        title="Clear checked items?"
        action="Clear items"
        onConfirm={async () => {
          if (
            await change((d) => {
              const selected = d.lists.find((l) => l.id === list.id)!;
              selected.items = selected.items.filter((i) => !i.done);
            }, 'Checked items cleared')
          )
            close();
        }}
      >
        This removes {checked} checked {checked === 1 ? 'item' : 'items'} from {list.name}.
      </Confirm>,
    );
  return (
    <>
      <Header
        title="Shared lists"
        subtitle={
          <span class="cut">
            {data.household} · {data.lists.length} {data.lists.length === 1 ? 'list' : 'lists'}
          </span>
        }
      >
        <Button icon="plus" onClick={() => open(<ListEditor />)}>
          List
        </Button>
        <Button kind="primary" icon="plus" onClick={add}>
          Item
        </Button>
      </Header>
      <main class="lists-grid">
        <section class="panel list-picker" aria-label="My lists">
          <h2>My lists</h2>
          <div class="scroll list-links">
            {data.lists.map((l) => (
              <button
                type="button"
                key={l.id}
                aria-pressed={list.id === l.id}
                onClick={() => setList(l.id)}
              >
                <span class="cut">{l.name}</span>
                <small>{l.items.length}</small>
              </button>
            ))}
          </div>
          <button class="note" type="button" onClick={() => open(<ListEditor list={list} />)}>
            <strong>Family note</strong>
            <span>{list.note || 'Add a note'}</span>
          </button>
        </section>
        <section class="panel list-detail" aria-label={list.name}>
          <div class="panel-heading">
            <h2 class="cut">{list.name}</h2>
            <small class="push">{count} left</small>
            {list.id === groceryId && count > 0 && (
              <Button
                kind="text"
                icon="phone"
                label="Take groceries with me"
                disabled={busy}
                onClick={() => open(<ShoppingCopy list={list} />)}
              />
            )}
            <Button
              kind="text"
              icon="edit"
              label="Edit list"
              onClick={() => open(<ListEditor list={list} />)}
            />
          </div>
          {list.items.length ? (
            <div class="scroll item-columns" key={list.id}>
              <GroupedItems list={list} />
              {!!checked && (
                <Button kind="text" className="clear-checked" onClick={clear}>
                  Clear checked ({checked})
                </Button>
              )}
            </div>
          ) : (
            <Empty
              icon="Lists"
              action={
                <Button kind="text" icon="plus" onClick={add}>
                  Add an item
                </Button>
              }
            >
              This list is empty
            </Empty>
          )}
        </section>
      </main>
    </>
  );
}
