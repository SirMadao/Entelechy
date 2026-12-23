/** Pictures in notebook pages (D-088): a device sends each once, and any paired device can fetch it. */
import { isPictureData, MAX_ALL_PICTURES, MAX_PICTURE_CHARS } from "../../shared/src/pictures";

export async function savePicture(db: D1Database, id: string, request: Request, now: number, room = MAX_ALL_PICTURES): Promise<{ status: number; error?: string }> {
  if (Number(request.headers.get("content-length") ?? 0) > MAX_PICTURE_CHARS) return { status: 413, error: "that picture is too big" };
  const data = await request.text();
  if (!isPictureData(data)) return { status: 400, error: "that is not a picture this can keep" };
  if (await db.prepare("SELECT 1 AS here FROM pictures WHERE id = ?").bind(id).first()) return { status: 200 };
  const used = (await db.prepare("SELECT COALESCE(SUM(size), 0) AS used FROM pictures").first<{ used: number }>())!.used;
  if (used + data.length > room) return { status: 507, error: "there is no room left for pictures" };
  await db.prepare("INSERT INTO pictures (id, data, size, received_at) VALUES (?, ?, ?, ?) ON CONFLICT (id) DO NOTHING").bind(id, data, data.length, now).run();
  return { status: 200 };
}

export const readPicture = async (db: D1Database, id: string): Promise<string | null> =>
  (await db.prepare("SELECT data FROM pictures WHERE id = ?").bind(id).first<{ data: string }>())?.data ?? null;
