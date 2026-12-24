import { clsx, type ClassValue } from "clsx";
import { extendTailwindMerge } from "tailwind-merge";

const merge = extendTailwindMerge({
  extend: { classGroups: { "font-size": [{ text: ["caption", "table", "body", "input", "section", "figure", "title"] }] } },
});

export const cn = (...inputs: ClassValue[]) => merge(clsx(inputs));
