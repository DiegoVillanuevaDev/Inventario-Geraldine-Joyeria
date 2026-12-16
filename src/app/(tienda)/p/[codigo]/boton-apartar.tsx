"use client";

import { useState } from "react";
import { ShoppingBag } from "lucide-react";
import type { ItemBolsa } from "@/lib/catalogo/catalogo";
import { useBolsa } from "../../bolsa";

export function BotonApartar({ item }: { item: ItemBolsa }) {
  const { agregar } = useBolsa();
  const [aviso, setAviso] = useState<string | null>(null);
  return (
    <div className="flex flex-col gap-2">
      <button
        type="button"
        onClick={() => setAviso(agregar(item))}
        className="flex h-14 items-center justify-center gap-2 rounded-full bg-oro-oscuro text-lg font-semibold text-white hover:bg-cafe"
      >
        <ShoppingBag className="size-6" aria-hidden />
        Apartar
      </button>
      {aviso && (
        <p role="alert" className="text-center text-alerta">
          {aviso}
        </p>
      )}
    </div>
  );
}
