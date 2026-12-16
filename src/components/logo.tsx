import Image from "next/image";

/** Logo de la tienda (se regenera con scripts/generar-iconos.mjs). */
export function Logo({ className = "", prioridad = false }: { className?: string; prioridad?: boolean }) {
  return <Image src="/marca/geraldine.png" alt="Geraldine Joyería y Accesorios" width={1200} height={215} priority={prioridad} className={className} />;
}

/** Para encabezados: el nombre del logo y debajo, en letra legible, qué es. */
export function LogoEncabezado() {
  return (
    <span className="flex flex-col items-center gap-1">
      <Image src="/marca/geraldine-nombre.png" alt="Geraldine" width={800} height={92} priority className="h-auto w-40 sm:w-52" />
      <span className="text-[0.65rem] leading-none tracking-[0.18em] text-oro-oscuro uppercase sm:text-xs">Joyería y Accesorios</span>
    </span>
  );
}
