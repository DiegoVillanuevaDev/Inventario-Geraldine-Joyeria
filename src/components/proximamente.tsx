import Link from "next/link";

/** Pantalla provisional para secciones que llegan en los siguientes pasos. */
export function Proximamente({ titulo, detalle }: { titulo: string; detalle: string }) {
  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-4 p-8 text-center">
      <h1 className="font-marca text-4xl font-semibold text-cafe">{titulo}</h1>
      <p className="max-w-md text-xl text-tinta-suave">{detalle}</p>
      <Link
        href="/panel"
        className="mt-4 flex min-h-16 items-center rounded-2xl bg-oro-oscuro px-10 text-xl font-semibold text-white active:bg-cafe"
      >
        Volver al inicio
      </Link>
    </div>
  );
}
