import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";
import { appearanceBootstrap } from "@/components/theme/appearance";
import { SiteFooter } from "@/components/layout/site-footer";
import { SiteHeader } from "@/components/layout/site-header";
import { competitionData } from "@/lib/data/competition";
import { demoPortalEnabled } from "@/lib/demo-config";
import "./globals.css";

const inter = localFont({
  src: "./fonts/InterVariable.woff2",
  weight: "100 900",
  variable: "--font-inter",
  display: "swap",
});

export const metadata: Metadata = {
  title: {
    default: "Modeling Life Underwater | CDC 2026",
    template: "%s | CDC 2026 Student Competition",
  },
  description: "The CDC 2026 student competition in underwater fish detection, tracking, and motion prediction.",
};

export const viewport: Viewport = { colorScheme: "light dark" };

export default async function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  const [competition, provider] = await Promise.all([
    competitionData.getCompetition(),
    process.env.CDC_RESOLVED_MODE === "demo" ? import("@/providers/portal-provider") : null,
  ]);

  const content = <main id="main-content" tabIndex={-1} className="outline-none">{children}</main>;

  return (
    <html lang="en" className={inter.variable} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: appearanceBootstrap }} />
      </head>
      <body>
        <SiteHeader showDemoPortal={demoPortalEnabled} />
        {provider ? <provider.PortalProvider>{content}</provider.PortalProvider> : content}
        <SiteFooter competition={competition} />
      </body>
    </html>
  );
}
