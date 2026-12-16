"use client";

import { useEffect, useRef } from "react";

/**
 * El botón Atrás de Android cierra la ventana que está encima (cobro, cámara,
 * detalle, Mi apartado) en lugar de sacar de la pantalla.
 *
 * Mientras haya ventanas abiertas hay UNA entrada extra en el historial. Atrás
 * la consume y cierra la de más arriba; si se cierra con su botón, la entrada
 * sobrante se quita sola.
 */
type Capa = { cerrar: () => void };

const capas: Capa[] = [];
/** La entrada extra está puesta en el historial. */
let puesta = false;
/** Se pidió quitarla y falta que el navegador lo confirme (popstate). */
let quitando = false;
let pendiente: ReturnType<typeof setTimeout> | null = null;
let escuchando = false;

const enNuestraEntrada = () => Boolean((window.history.state as { capa?: boolean } | null)?.capa);

function sincronizar() {
  if (quitando) return;
  if (capas.length > 0 && !puesta) {
    puesta = true;
    window.history.pushState({ ...window.history.state, capa: true }, "");
  } else if (capas.length === 0 && puesta) {
    puesta = false;
    // Si se tocó un enlace dentro de la ventana ya estamos en otra entrada.
    if (!enNuestraEntrada()) return;
    quitando = true;
    window.history.back();
  }
}

/** En un momento aparte: cerrar una y abrir otra enseguida no toca el historial. */
function programar() {
  if (pendiente) clearTimeout(pendiente);
  pendiente = setTimeout(() => {
    pendiente = null;
    sincronizar();
  }, 0);
}

function alMoverse() {
  if (quitando) {
    quitando = false;
    programar();
    return;
  }
  if (!puesta || enNuestraEntrada()) return;
  puesta = false;
  capas.at(-1)?.cerrar();
  programar();
}

export function useCerrarConAtras(cerrar: () => void, abierta = true) {
  const ultima = useRef(cerrar);
  useEffect(() => {
    ultima.current = cerrar;
  });
  useEffect(() => {
    if (!abierta) return;
    if (!escuchando) {
      escuchando = true;
      window.addEventListener("popstate", alMoverse);
    }
    const capa: Capa = { cerrar: () => ultima.current() };
    capas.push(capa);
    programar();
    return () => {
      capas.splice(capas.indexOf(capa), 1);
      programar();
    };
  }, [abierta]);
}
