"use client";

import { useEffect, useRef, useState } from "react";
import { CheckCircle2, X, XCircle } from "lucide-react";
import { useCerrarConAtras } from "@/lib/capa";
import { crearFiltroLecturas } from "@/lib/venta/lecturas";

type Lectura = { ok: boolean; mensaje: string };

type DetectorNativo = { detect(fuente: CanvasImageSource): Promise<{ rawValue: string }[]> };
type ClaseDetector = {
  new (opciones: { formats: string[] }): DetectorNativo;
  getSupportedFormats(): Promise<string[]>;
};

/**
 * Cámara a pantalla completa que lee QR (y códigos de barras si el navegador
 * puede). Se queda abierta para escanear varias piezas seguidas. Cada etiqueta
 * cuenta una vez mientras esté a la vista (ver crearFiltroLecturas).
 */
export function EscanerCamara({
  alLeer,
  alCerrar,
}: {
  /** Recibe el texto leído y devuelve qué mostrar. */
  alLeer: (texto: string) => Lectura;
  alCerrar: () => void;
}) {
  const video = useRef<HTMLVideoElement>(null);
  const [error, setError] = useState<string | null>(null);
  const [lectura, setLectura] = useState<(Lectura & { n: number }) | null>(null);
  useCerrarConAtras(alCerrar);
  const alLeerRef = useRef(alLeer);
  useEffect(() => {
    alLeerRef.current = alLeer;
  }, [alLeer]);

  useEffect(() => {
    let activo = true;
    let flujo: MediaStream | null = null;
    let temporizador: ReturnType<typeof setTimeout> | undefined;
    const esNueva = crearFiltroLecturas();
    let n = 0;

    async function iniciar() {
      if (!navigator.mediaDevices?.getUserMedia) {
        setError("Este navegador no permite usar la cámara aquí (necesita https).");
        return;
      }
      try {
        flujo = await navigator.mediaDevices.getUserMedia({
          audio: false,
          video: { facingMode: { ideal: "environment" }, width: { ideal: 1280 }, height: { ideal: 720 } },
        });
      } catch (e) {
        const nombre = e instanceof DOMException ? e.name : "";
        setError(
          nombre === "NotAllowedError"
            ? "No hay permiso para la cámara. Abre Chrome, toca los tres puntos → Configuración → Configuración de sitios → Cámara, permite esta página y vuelve a entrar."
            : nombre === "NotFoundError"
              ? "No se encontró una cámara."
              : "No se pudo abrir la cámara.",
        );
        return;
      }
      if (!activo || !video.current) return flujo.getTracks().forEach((t) => t.stop());
      video.current.srcObject = flujo;
      await video.current.play().catch(() => {});

      const leer = await crearLector();
      const ciclo = async () => {
        if (!activo || !video.current) return;
        try {
          const v = video.current;
          if (v.readyState >= 2) {
            const texto = await leer(v);
            if (texto && esNueva(texto, performance.now())) {
              const resultado = alLeerRef.current(texto);
              if (activo) setLectura({ ...resultado, n: ++n });
            }
          }
        } catch {}
        if (activo) temporizador = setTimeout(ciclo, 120);
      };
      ciclo();
    }

    iniciar();
    return () => {
      activo = false;
      clearTimeout(temporizador);
      flujo?.getTracks().forEach((t) => t.stop());
    };
  }, []);

  useEffect(() => {
    const cerrarConEsc = (e: KeyboardEvent) => e.key === "Escape" && alCerrar();
    window.addEventListener("keydown", cerrarConEsc);
    return () => window.removeEventListener("keydown", cerrarConEsc);
  }, [alCerrar]);

  return (
    <div className="fixed inset-0 z-50 flex flex-col bg-black text-white" role="dialog" aria-label="Escanear con la cámara">
      <div className="relative flex-1 overflow-hidden">
        <video ref={video} playsInline muted className="h-full w-full object-cover" />
        {!error && (
          <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
            <div className="aspect-square w-3/5 max-w-sm rounded-3xl border-4 border-white/80 shadow-[0_0_0_100vmax_rgba(0,0,0,0.45)]" />
          </div>
        )}
        {error && (
          <div className="absolute inset-0 flex items-center justify-center p-8 text-center text-xl">{error}</div>
        )}
        {lectura && (
          <p
            key={lectura.n}
            aria-live="assertive"
            className={[
              "absolute inset-x-4 top-4 mx-auto flex max-w-xl items-center gap-3 rounded-2xl px-5 py-4 text-xl font-semibold shadow-lg",
              lectura.ok ? "bg-exito text-white" : "bg-peligro text-white",
            ].join(" ")}
          >
            {lectura.ok ? <CheckCircle2 className="size-7 shrink-0" /> : <XCircle className="size-7 shrink-0" />}
            {lectura.mensaje}
          </p>
        )}
      </div>
      <div className="flex items-center justify-between gap-4 p-4">
        <p className="text-lg text-white/80">
          {lectura?.ok ? "Para sumar otra igual, aparta la cámara y vuelve a apuntar" : "Apunta al código QR de la etiqueta"}
        </p>
        <button
          type="button"
          onClick={alCerrar}
          className="flex min-h-16 items-center gap-2 rounded-2xl bg-white px-8 text-xl font-semibold text-cafe active:bg-oro-claro"
        >
          <X className="size-6" /> Listo
        </button>
      </div>
    </div>
  );
}

/** Usa el lector nativo (Chrome en Android) y, si no hay, jsQR. */
async function crearLector(): Promise<(v: HTMLVideoElement) => Promise<string | null>> {
  const Nativo = (globalThis as { BarcodeDetector?: ClaseDetector }).BarcodeDetector;
  if (Nativo) {
    try {
      const soportados = await Nativo.getSupportedFormats();
      const formatos = ["qr_code", "code_128", "code_39", "ean_13"].filter((f) => soportados.includes(f));
      if (formatos.includes("qr_code")) {
        const detector = new Nativo({ formats: formatos });
        return async (v) => (await detector.detect(v))[0]?.rawValue ?? null;
      }
    } catch {}
  }

  const { default: jsQR } = await import("jsqr");
  const lienzo = document.createElement("canvas");
  const ctx = lienzo.getContext("2d", { willReadFrequently: true });
  return async (v) => {
    if (!ctx) return null;
    const escala = Math.min(1, 720 / Math.max(v.videoWidth, v.videoHeight));
    lienzo.width = Math.round(v.videoWidth * escala);
    lienzo.height = Math.round(v.videoHeight * escala);
    ctx.drawImage(v, 0, 0, lienzo.width, lienzo.height);
    const img = ctx.getImageData(0, 0, lienzo.width, lienzo.height);
    return jsQR(img.data, img.width, img.height, { inversionAttempts: "dontInvert" })?.data ?? null;
  };
}
