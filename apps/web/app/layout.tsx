import type { Metadata } from "next";
import type { ReactNode } from "react";
import { appFont } from "./fonts";
import { Providers } from "./providers";
import "./globals.css";

export const metadata: Metadata = {
  title: "Prudent Monitoring",
  description: "Monitoring of investor-financed trades",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning className={appFont.variable}>
      <body>
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
