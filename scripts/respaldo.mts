/**
 * Corre el respaldo diario a mano, con la misma función que usa Netlify, y lo
 * sube al bucket "respaldos".
 *
 *   npm run respaldo                          (base local, .env.local)
 *   npm run respaldo -- --env .env.produccion (producción)
 */
import respaldoDiario from "../netlify/functions/respaldo-diario.mjs";
import { cargarEntorno, clienteSecreto } from "./entorno.mjs";

const { archivo } = cargarEntorno(process.argv.slice(2));
clienteSecreto(archivo); // valida las variables y muestra a qué base va
const respuesta = await respaldoDiario();
console.log(respuesta.status === 200 ? await respuesta.json() : await respuesta.text());
process.exit(respuesta.status === 200 ? 0 : 1);
