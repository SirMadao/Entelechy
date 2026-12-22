/** To-do storage (D-064): a daily and a weekly list, kept as records. */
import { newId } from "../../../shared/src/ids";
import { foldTodos, type Todo, type TodoBody } from "../../../shared/src/todos";
import { editBlock, loadBlocks } from "./chronos";
import type { EntelechyDb } from "./db";
import { write } from "./write";

export async function loadTodos(db: EntelechyDb): Promise<Todo[]> {
  return foldTodos(await db.records.where("kind").anyOf("todo.create", "todo.edit", "todo.tick", "todo.delete").toArray());
}

export async function createTodo(db: EntelechyDb, body: TodoBody, now = Date.now()): Promise<string> {
  const id = newId(now);
  await write(db, "todo.create", id, { ...body, title: body.title.trim() }, { now });
  return id;
}

/** Changes a to-do. Blocks planned from it that have not started take its new name too. */
export async function editTodo(db: EntelechyDb, id: string, body: TodoBody, now = Date.now()): Promise<void> {
  const title = body.title.trim();
  await write(db, "todo.edit", id, { title, list: body.list, on: body.on }, { now });
  for (const b of await loadBlocks(db)) {
    if (b.deleted || b.todoId !== id || b.title === title || b.start <= now) continue;
    await editBlock(db, b.id, { activityId: b.activityId, subject: b.subject, start: b.start, end: b.end, title, todoId: id }, now);
  }
}

export async function tickTodo(db: EntelechyDb, id: string, done: boolean, now = Date.now()): Promise<void> {
  await write(db, "todo.tick", id, { done }, { now });
}

export async function deleteTodo(db: EntelechyDb, id: string, now = Date.now()): Promise<void> {
  await write(db, "todo.delete", id, {}, { now });
}
