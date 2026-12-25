import type { Metadata } from "next";
import type { ReactNode } from "react";
import { Opening, startOpening } from "@/components/opening/opening";
import "./globals.css";
import { Providers } from "./providers";

export const metadata: Metadata = {
  title: { default: "GraphSentinel", template: "%s | GraphSentinel" },
  description: "Financial fraud detection and investigation on OrientDB",
};

// Runs before the first paint, so a saved dark theme does not flash light.
const applyTheme = `try{if(localStorage.getItem("theme")==="dark")document.documentElement.dataset.theme="dark"}catch{}`;

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: `${applyTheme}${startOpening}` }} />
      </head>
      <body>
        <Opening />
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
