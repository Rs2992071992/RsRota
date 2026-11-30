"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const SEPARADORES = [
  { href: "/escritorio/saidas", label: "Calendário" },
  { href: "/escritorio/saidas/pedidos", label: "Pedidos" },
  { href: "/escritorio/saidas/voltas", label: "Voltas-modelo" },
];

export default function SaidasNav() {
  const pathname = usePathname();
  return (
    <div className="flex gap-1 border-b border-gray-200">
      {SEPARADORES.map((s) => {
        const ativo = pathname === s.href;
        return (
          <Link
            key={s.href}
            href={s.href}
            className={`-mb-px border-b-2 px-3 py-2 text-sm font-medium transition ${
              ativo ? "border-brand text-brand" : "border-transparent text-gray-500 hover:text-gray-800"
            }`}
          >
            {s.label}
          </Link>
        );
      })}
    </div>
  );
}
