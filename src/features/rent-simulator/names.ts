import type { Copy } from "./copy";
import type { SimulatorInput } from "./engine";

/**
 * Nombre a mostrar de un arrendamiento: el que escribió la persona o, si lo dejó vacío, la categoría
 * en el idioma activo (con número si hay varias líneas sin nombre en la misma categoría).
 */
export function lineName(input: SimulatorInput, index: number, c: Copy): string {
  const line = input.lines[index];
  if (!line) return "";
  const label = line.label.trim();
  if (label) return label;
  const base = c.categories[line.category];
  const unnamedSameCategory = input.lines.filter((l) => l.category === line.category && !l.label.trim());
  return unnamedSameCategory.length <= 1 ? base : `${base} ${unnamedSameCategory.indexOf(line) + 1}`;
}
