"use client";

import { useRef, useState } from "react";
import Image from "next/image";

/** Fotos con deslizamiento (scroll-snap) y miniaturas. */
export function Galeria({ fotos, nombre }: { fotos: string[]; nombre: string }) {
  const carril = useRef<HTMLDivElement>(null);
  const [actual, setActual] = useState(0);

  function ir(i: number) {
    const c = carril.current;
    if (c) c.scrollTo({ left: i * c.clientWidth, behavior: "smooth" });
  }

  return (
    <div className="flex flex-col gap-3">
      <div
        ref={carril}
        onScroll={(e) => setActual(Math.round(e.currentTarget.scrollLeft / e.currentTarget.clientWidth))}
        className="flex aspect-square snap-x snap-mandatory overflow-x-auto rounded-3xl bg-oro-claro [scrollbar-width:none]"
      >
        {fotos.map((src, i) => (
          <div key={src} className="relative w-full shrink-0 snap-center">
            <Image
              src={src}
              alt={fotos.length > 1 ? `${nombre} (foto ${i + 1} de ${fotos.length})` : nombre}
              fill
              sizes="(min-width: 768px) 560px, 100vw"
              quality={80}
              preload={i === 0}
              className="object-cover"
            />
          </div>
        ))}
      </div>
      {fotos.length > 1 && (
        <div className="flex gap-2">
          {fotos.map((src, i) => (
            <button
              key={src}
              type="button"
              onClick={() => ir(i)}
              aria-label={`Ver foto ${i + 1}`}
              aria-current={i === actual}
              className={`relative size-16 overflow-hidden rounded-xl border-2 ${i === actual ? "border-cafe" : "border-transparent opacity-70"}`}
            >
              <Image src={src} alt="" fill sizes="64px" quality={70} className="object-cover" />
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
