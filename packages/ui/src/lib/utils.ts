import { clsx, type ClassValue } from "clsx";
import { extendTailwindMerge } from "tailwind-merge";

// Our own radius and text names, so a class such as rounded-inner replaces
// rounded-full instead of sitting beside it and losing on stylesheet order.
const merge = extendTailwindMerge({
  extend: {
    theme: { radius: ["card", "field", "inner"] },
    classGroups: {
      "font-size": [
        {
          text: [
            "headline",
            "headline-compact",
            "figure",
            "page-title",
            "section-title",
            "body",
            "label",
            "caption",
          ],
        },
      ],
    },
  },
});

export function cn(...inputs: ClassValue[]): string {
  return merge(clsx(inputs));
}
