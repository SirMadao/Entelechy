import { expect, it } from "vitest";
import { newId } from "../../shared/src/ids";
import { MAX_PICTURE_CHARS } from "../../shared/src/pictures";
import { handleApi, type Env } from "../src/index";
import { savePicture } from "../src/pictures";
import { makeD1 } from "./d1-shim";

const ORIGIN = "https://entelechy.example";
const DOT = "data:image/png;base64,iVBORw0KGgo=";

it("keeps a picture for paired devices only, and only if it is one", async () => {
  const env = { DB: makeD1(), PAIRING_PASSPHRASE: "pass", ASSETS: {} } as unknown as Env;
  const call = (path: string, method: string, body?: string, headers: Record<string, string> = {}) => handleApi(new Request(ORIGIN + path, { method, headers, body }), env, 1);
  const cookie = (await call("/api/pair", "POST", JSON.stringify({ deviceId: newId(), name: "PC", passphrase: "pass" }), { origin: ORIGIN })).headers.get("set-cookie")!.split(";")[0]!;
  const mine = { cookie, origin: ORIGIN }, at = `/api/pictures/${newId()}`;
  expect((await call(at, "PUT", DOT, { origin: ORIGIN })).status).toBe(401);
  expect((await call(at, "PUT", DOT, { cookie })).status).toBe(403);
  expect((await call(at, "GET", undefined, mine)).status).toBe(404);
  for (const bad of ["hello", "data:image/svg+xml;base64,AAAA", "data:text/html;base64,AAAA", `data:image/png;base64,${"A".repeat(MAX_PICTURE_CHARS)}`]) expect((await call(at, "PUT", bad, mine)).status).toBe(400);
  expect((await call(at, "PUT", DOT, mine)).status).toBe(200);
  // Sending it again is harmless, and never changes it.
  expect((await call(at, "PUT", DOT.replace("png", "gif"), mine)).status).toBe(200);
  expect(await (await call(at, "GET", undefined, mine)).json()).toEqual({ data: DOT });
  expect((await call(at, "GET")).status).toBe(401);
  // Records always have room: pictures stop first.
  expect(await savePicture(env.DB, newId(), new Request(ORIGIN, { method: "PUT", body: DOT }), 1, DOT.length * 2 - 1)).toMatchObject({ status: 507 });
});
