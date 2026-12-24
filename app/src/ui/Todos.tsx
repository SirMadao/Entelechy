/**
 * To-do lists (D-065): the Today and This week lists beside Chronos's day
 * view, and the short panel on Cockpit.
 */
import { british } from "./format";
import { useState } from "react";
import { minuteOfDay, mondayOf, showClock, type BlockView } from "../../../shared/src/chronos";
import { dayKey } from "../../../shared/src/day";
import { MAX_TODO_TITLE, todoDate, todosForDay, todosForWeek, type DayTodo, type Todo, type TodoList } from "../../../shared/src/todos";
import { createTodo, editTodo, tickTodo } from "../db/todos";
import { db, sync } from "../state";
import "./Todos.css";

export const TODO_DRAG = "text/x-entelechy-todo";

const shortDay = (day: string, options: Intl.DateTimeFormatOptions = { weekday: "short", day: "numeric", month: "short" }) =>
  british(new Date(`${day}T12:00:00Z`), { ...options, timeZone: "UTC" });

/** What the lists are called for the day on screen: "Today" or "Thu 15 Apr"; "This week" or "Week of 19 Apr". */
export const listName = (list: TodoList, day: string, today: string) =>
  list === "day" ? (day === today ? "Today" : shortDay(day))
  : mondayOf(day) === mondayOf(today) ? "This week" : `Week of ${shortDay(mondayOf(day), { day: "numeric", month: "short" })}`;

function Check({ todo, onTick }: { todo: Todo; onTick: (t: Todo) => void }) {
  const done = todo.doneAt !== null;
  return <button className="todo-check" role="checkbox" aria-checked={done} aria-label={todo.title} onClick={() => onTick(todo)}>{done ? "✓" : ""}</button>;
}

export function TodoLists({ list, day, today, todos, blocks, changed, fail, onPlan, onDelete, onDragEnd }: {
  list: TodoList;
  /** The day Chronos is showing. */
  day: string;
  today: string;
  todos: readonly Todo[];
  blocks: readonly BlockView[];
  changed: () => Promise<void>;
  fail: (err: unknown) => void;
  onPlan: (t: Todo) => void;
  onDelete: (t: Todo) => void;
  onDragEnd: () => void;
}) {
  const [text, setText] = useState("");
  const [editing, setEditing] = useState<{ id: string; title: string } | null>(null);
  const week = todosForWeek(todos, day, today);
  const items: (Todo | DayTodo)[] = list === "day" ? todosForDay(todos, day, today) : week.items;
  const done = items.filter((t) => t.doneAt !== null).length;
  const target = todoDate(list, day, today);
  const name = listName(list, target, today);

  const run = (work: () => Promise<unknown>) => void work().then(changed).then(() => sync.soon()).catch(fail);
  const tick = (t: Todo) => run(() => tickTodo(db, t.id, t.doneAt === null));
  const carry = (t: Todo) => editTodo(db, t.id, { title: t.title, list: "week", on: week.monday });
  const rename = (t: Todo) => {
    const title = editing?.title.trim();
    setEditing(null);
    if (title && title !== t.title) run(() => editTodo(db, t.id, { title, list: t.list, on: t.on }));
  };
  const planned = (t: Todo) => {
    const mine = blocks.filter((b) => !b.deleted && b.todoId === t.id);
    const b = mine.find((x) => x.end > Date.now()) ?? mine[mine.length - 1];
    if (!b) return null;
    const on = dayKey(b.start);
    return `${on === day ? "" : `${shortDay(on, { weekday: "short" })} `}${showClock(minuteOfDay(b.start))}`;
  };

  return (
    <div className="todos" data-testid="todos">

      <form className="todo-add" onSubmit={(e) => {
        e.preventDefault();
        const title = text.trim();
        if (!title) return;
        setText(""); // At once, so a second Enter cannot add it twice.
        run(() => createTodo(db, { title, list, on: target }).catch((err) => { setText(title); throw err; }));
      }}>
        <input aria-label={`New to-do for ${name}`} placeholder={`Add to ${name}`} maxLength={MAX_TODO_TITLE} value={text} onChange={(e) => setText(e.target.value)} />
        <button type="submit" disabled={!text.trim()}>Add</button>
      </form>

      {list === "week" && week.left.length > 0 && (
        <section className="todo-left" aria-label="Left from last week">
          <div className="todo-left-head">
            <strong>{week.left.length} left from before</strong>
            {week.left.length > 1 && <button className="link" onClick={() => run(async () => { for (const t of week.left) await carry(t); })}>Carry all</button>}
          </div>
          <ul>
            {week.left.map((t) => (
              <li key={t.id}>
                <Check todo={t} onTick={tick} />
                <span className="todo-title">{t.title}</span>
                <button className="link" aria-label={`Carry ${t.title}`} onClick={() => run(() => carry(t))}>Carry</button>
                <button className="link" aria-label={`Drop ${t.title}`} onClick={() => onDelete(t)}>Drop</button>
              </li>
            ))}
          </ul>
        </section>
      )}

      {items.length > 0 ? (
        <ul className="todo-list" aria-label={`To-dos: ${listName(list, day, today)}`}>
          {items.map((t) => {
            const isDone = t.doneAt !== null;
            const when = planned(t);
            return (
              <li key={t.id} className={isDone ? "done" : ""} draggable={!isDone && editing?.id !== t.id}
                onDragStart={(e) => { e.dataTransfer.setData(TODO_DRAG, t.id); e.dataTransfer.effectAllowed = "copy"; }}
                onDragEnd={onDragEnd}>
                <Check todo={t} onTick={tick} />
                {editing?.id === t.id ? (
                  <input className="todo-title" aria-label={`Rename ${t.title}`} autoFocus maxLength={MAX_TODO_TITLE} value={editing.title}
                    onChange={(e) => setEditing({ id: t.id, title: e.target.value })} onBlur={() => rename(t)}
                    onKeyDown={(e) => { if (e.key === "Enter") rename(t); if (e.key === "Escape") setEditing(null); }} />
                ) : (
                  <button className="todo-title" title="Rename" onClick={() => setEditing({ id: t.id, title: t.title })}>
                    {t.title}{"carried" in t && t.carried && <small>carried</small>}
                  </button>
                )}
                {!isDone && (when
                  ? <time title="Planned in Chronos">{when}</time>
                  : <button className="link" aria-label={`Plan ${t.title}`} onClick={() => onPlan(t)}>Plan</button>)}
                <button className="todo-x" aria-label={`Delete to-do ${t.title}`} onClick={() => onDelete(t)}>×</button>
              </li>
            );
          })}
        </ul>
      ) : <p className="hint">Nothing on this list yet.</p>}

      <p className="hint todo-foot">
        {items.length > 0 && <strong data-testid="todo-count">{done}/{items.length} done. </strong>}
        {list === "day" ? "Press Plan or drag one onto the day. Unfinished ones carry over." : "Press Plan or drag one onto the day. Starts fresh each Monday."}
      </p>
    </div>
  );
}

const ON_COCKPIT = 3;

/** Cockpit: today's next few to-dos, tickable, and how the week's list is going. */
export function TodosToday({ todos, today, changed }: { todos: readonly Todo[]; today: string; changed: (work: () => Promise<unknown>) => void }) {
  const items = todosForDay(todos, today, today);
  const open = items.filter((t) => t.doneAt === null);
  const week = todosForWeek(todos, today, today);
  const [text, setText] = useState("");
  const [all, showAll] = useState(false);
  return (
    <section className="panel todos-today" aria-labelledby="todos-title">
      <div className="panel-head"><h2 id="todos-title">To-dos</h2><a className="button" href="#/chronos">Open Chronos →</a></div>
      {open.length > 0 ? (
        <ul>
          {(all ? open : open.slice(0, ON_COCKPIT)).map((t) => (
            <li key={t.id}>
              <Check todo={t} onTick={() => changed(() => tickTodo(db, t.id, true))} />
              <span className="todo-title">{t.title}{t.carried && <small>carried</small>}</span>
            </li>
          ))}
        </ul>
      ) : <p className="muted">{items.length ? "Today's list is done." : "No to-dos for today."}</p>}
      <form className="todo-add" onSubmit={(e) => {
        e.preventDefault();
        const title = text.trim();
        if (!title) return;
        setText(""); // At once, so a second Enter cannot add it twice.
        changed(() => createTodo(db, { title, list: "day", on: today }).catch((err) => { setText(title); throw err; }));
      }}>
        <input aria-label="New to-do for Today" placeholder="Add to Today" maxLength={MAX_TODO_TITLE} value={text} onChange={(e) => setText(e.target.value)} />
        <button type="submit" disabled={!text.trim()}>Add</button>
      </form>
      <div className="mono small" data-testid="todo-summary">
        Today {items.length - open.length}/{items.length}
        {open.length > ON_COCKPIT && <> · <button className="link" aria-expanded={all} onClick={() => showAll(!all)}>{all ? "Show fewer" : `${open.length - ON_COCKPIT} more to do`}</button></>}
        {" · "}This week {week.done}/{week.items.length}
        {week.left.length > 0 && ` · ${week.left.length} left from before`}
      </div>
    </section>
  );
}
