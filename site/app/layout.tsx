import type { Metadata, Viewport } from "next";
import "./globals.css";
import { GeistSans } from "geist/font/sans";
import { GeistMono } from "geist/font/mono";
import { Shell } from "@/components/Shell";
import { Footer } from "@/components/Blocks";
import { getSectors, getTrending, SITE_URL, soft } from "@/lib/api";

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: { default: "CalScan: Calories, nutrition facts and AI meal scanning", template: "%s | CalScan" },
  description: "Calories and full nutrition facts for whole foods, packaged products, restaurant meals and recipes, from USDA and Open Food Facts data. Scan a photo of your meal with CalScan Pro.",
  applicationName: "CalScan",
  // Safari on iPhone shows Apple's "Open in the App Store" banner
  itunes: { appId: "6798120841" },
  openGraph: { type: "website", siteName: "CalScan", url: SITE_URL, images: [{ url: "/mascot.png", width: 512, height: 512 }] },
  twitter: { card: "summary" },
  icons: { icon: "/mascot.png", apple: "/mascot.png" },
};
export const viewport: Viewport = { themeColor: "#012C1C", colorScheme: "dark", viewportFit: "cover", width: "device-width", initialScale: 1 };

export const revalidate = 300;

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const [t, s] = await Promise.all([soft(getTrending()), soft(getSectors())]);
  const foods = t?.data ?? [], sectors = s?.data ?? [];
  return (
    <html lang="en" className={`${GeistSans.variable} ${GeistMono.variable}`}>
      <body>
        <Shell foods={foods} sectors={sectors}>
          <main id="main">{children}</main>
          <Footer foods={foods} sectors={sectors} />
        </Shell>
      </body>
    </html>
  );
}
