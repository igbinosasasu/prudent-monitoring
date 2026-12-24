import { Geologica } from "next/font/google";

// Reddit Sans and Inter are the tested alternatives: swap the import and the
// call. Any other font must carry the naira sign, which most do not, and the
// sign lives in latin-ext.
export const appFont = Geologica({
  subsets: ["latin", "latin-ext"],
  variable: "--font-app",
});
