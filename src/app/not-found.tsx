import Link from "next/link";

export default function NoEncontrado() {
  return (
    <main className="flex flex-1 flex-col items-center justify-center gap-4 p-8 text-center">
      <p className="font-marca text-4xl font-semibold text-cafe">No encontramos esta página</p>
      <p className="text-tinta-suave">Puede que la pieza ya no esté disponible.</p>
      <Link href="/" className="flex h-12 items-center rounded-full bg-oro-oscuro px-6 font-semibold text-white hover:bg-cafe">
        Ver el catálogo
      </Link>
    </main>
  );
}
