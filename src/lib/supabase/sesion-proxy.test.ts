import { NextRequest } from "next/server";
import { beforeAll, describe, expect, it } from "vitest";
import { actualizarSesion } from "./sesion-proxy";

// Un puerto donde no hay nada: como si Supabase no respondiera.
beforeAll(() => {
  process.env.NEXT_PUBLIC_SUPABASE_URL = "http://127.0.0.1:9";
  process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY = "prueba";
});

const b64 = (o: object) => Buffer.from(JSON.stringify(o)).toString("base64url");
function cookieDeSesion() {
  const exp = Math.floor(Date.now() / 1000) + 3600;
  const token = `${b64({ alg: "HS256", typ: "JWT" })}.${b64({ sub: "x", exp })}.${"a".repeat(43)}`;
  const sesion = { access_token: token, refresh_token: "r", token_type: "bearer", expires_in: 3600, expires_at: exp, user: { id: "x" } };
  return `sb-127-auth-token=base64-${b64(sesion)}`;
}

describe("actualizarSesion", () => {
  it("sin sesión manda al login", async () => {
    const r = await actualizarSesion(new NextRequest("http://localhost:3000/panel/vender"));
    expect(r.headers.get("location")).toBe("http://localhost:3000/login?siguiente=%2Fpanel%2Fvender");
  });
  it("si Supabase no responde no saca a quien tenía sesión", async () => {
    const r = await actualizarSesion(new NextRequest("http://localhost:3000/panel/vender", { headers: { cookie: cookieDeSesion() } }));
    expect(r.headers.get("location")).toBeNull();
  });
});
