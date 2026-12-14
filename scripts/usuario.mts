/**
 * Usuarios del panel (la app no tiene registro: se crean aquí).
 *
 *   npm run usuario -- lista
 *   npm run usuario -- crear --correo ana@ejemplo.com --nombre Ana --rol duena
 *   npm run usuario -- clave --correo ana@ejemplo.com        (contraseña nueva)
 *   npm run usuario -- desactivar --correo ana@ejemplo.com   (ya no puede entrar)
 *   npm run usuario -- activar --correo ana@ejemplo.com
 *
 * Roles: duena, admin, empleada. Agrega --env .env.produccion para producción.
 * Si no se da --clave, se genera una y se muestra una sola vez.
 */
import { randomInt } from "node:crypto";
import { parseArgs } from "node:util";
import type { User } from "@supabase/supabase-js";
import { cargarEntorno, clienteSecreto } from "./entorno.mjs";

const ROLES = ["duena", "admin", "empleada"] as const;
type Rol = (typeof ROLES)[number];

const { args, archivo } = cargarEntorno(process.argv.slice(2));
const { positionals, values } = parseArgs({
  args,
  allowPositionals: true,
  options: { correo: { type: "string" }, nombre: { type: "string" }, rol: { type: "string" }, clave: { type: "string" } },
});
const accion = positionals[0];
const correo = values.correo?.trim().toLowerCase();

function salir(mensaje: string): never {
  console.error(mensaje);
  process.exit(1);
}

/** 12 caracteres sin los que se confunden (0/O, 1/l/I). */
function claveNueva(): string {
  const letras = "abcdefghjkmnpqrstuvwxyzABCDEFGHJKMNPQRSTUVWXYZ23456789";
  return Array.from({ length: 12 }, () => letras[randomInt(letras.length)]).join("");
}

if (!accion || !["lista", "crear", "clave", "desactivar", "activar"].includes(accion)) {
  salir("Uso: npm run usuario -- <lista|crear|clave|desactivar|activar> [--correo …] [--nombre …] [--rol duena|admin|empleada] [--clave …] [--env archivo]");
}
if (accion !== "lista" && !correo) salir("Falta --correo.");

const supabase = clienteSecreto(archivo);

async function todosLosUsuarios(): Promise<User[]> {
  const usuarios: User[] = [];
  for (let page = 1; ; page++) {
    const { data, error } = await supabase.auth.admin.listUsers({ page, perPage: 200 });
    if (error) throw error;
    usuarios.push(...data.users);
    if (data.users.length < 200) return usuarios;
  }
}

async function buscar(): Promise<User> {
  const u = (await todosLosUsuarios()).find((x) => x.email?.toLowerCase() === correo);
  if (!u) salir(`No hay un usuario con el correo ${correo}.`);
  return u;
}

if (accion === "lista") {
  const usuarios = await todosLosUsuarios();
  const { data: perfiles, error } = await supabase.from("perfiles").select("id, nombre, rol, activo");
  if (error) throw error;
  const porId = new Map((perfiles ?? []).map((p) => [p.id, p]));
  console.table(
    usuarios.map((u) => {
      const p = porId.get(u.id);
      return { correo: u.email, nombre: p?.nombre ?? "(sin perfil)", rol: p?.rol ?? "-", activo: p?.activo ?? false, ultimo_ingreso: u.last_sign_in_at?.slice(0, 16) ?? "nunca" };
    }),
  );
} else if (accion === "crear") {
  const nombre = values.nombre?.trim();
  const rol = values.rol as Rol | undefined;
  if (!nombre) salir("Falta --nombre (el nombre que saluda en el inicio).");
  if (!rol || !ROLES.includes(rol)) salir(`--rol debe ser uno de: ${ROLES.join(", ")}.`);
  const clave = values.clave ?? claveNueva();
  if (clave.length < 8) salir("La contraseña debe tener al menos 8 caracteres.");

  const { data, error } = await supabase.auth.admin.createUser({ email: correo, password: clave, email_confirm: true, user_metadata: { nombre } });
  if (error) salir(`No se pudo crear: ${error.message}`);
  const { error: errorPerfil } = await supabase.from("perfiles").insert({ id: data.user.id, nombre, rol });
  if (errorPerfil) {
    await supabase.auth.admin.deleteUser(data.user.id);
    salir(`No se pudo crear el perfil: ${errorPerfil.message}`);
  }
  console.log(`Listo: ${nombre} (${rol}) puede entrar con ${correo}`);
  if (!values.clave) console.log(`Contraseña: ${clave}\n(Anótala y dásela en persona; no se vuelve a mostrar.)`);
} else if (accion === "clave") {
  const u = await buscar();
  const clave = values.clave ?? claveNueva();
  if (clave.length < 8) salir("La contraseña debe tener al menos 8 caracteres.");
  const { error } = await supabase.auth.admin.updateUserById(u.id, { password: clave });
  if (error) salir(`No se pudo cambiar: ${error.message}`);
  console.log(`Contraseña nueva de ${correo}${values.clave ? " guardada." : `: ${clave}\n(No se vuelve a mostrar.)`}`);
} else {
  const u = await buscar();
  const activo = accion === "activar";
  const { error, count } = await supabase.from("perfiles").update({ activo }, { count: "exact" }).eq("id", u.id);
  if (error) salir(`No se pudo cambiar: ${error.message}`);
  if (!count) salir(`${correo} no tiene perfil; créalo de nuevo con "crear".`);
  console.log(activo ? `${correo} puede entrar otra vez.` : `${correo} ya no puede usar el panel.`);
}
