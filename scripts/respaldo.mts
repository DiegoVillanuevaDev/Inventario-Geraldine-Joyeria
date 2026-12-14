/**
 * Corre el respaldo diario a mano, con la misma función que usa Netlify.
 * Lee .env.local (URL y llave secreta) y sube el archivo al bucket "respaldos".
 *
 *   npm run respaldo
 */
import { existsSync } from "node:fs";
import respaldoDiario from "../netlify/functions/respaldo-diario.mjs";

if (existsSync(".env.local")) process.loadEnvFile(".env.local");
const respuesta = await respaldoDiario();
console.log(respuesta.status === 200 ? await respuesta.json() : await respuesta.text());
process.exit(respuesta.status === 200 ? 0 : 1);
