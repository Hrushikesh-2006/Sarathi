import type { Metadata, Viewport } from "next";
import "./globals.css";
import { Navbar } from "@/components/shared";
import { LanguageProvider } from "@/components/shared/LanguageProvider";
import { InstallAppButton } from "@/components/pwa/InstallAppButton";

export const metadata: Metadata = {
  title: "SARATHI — Guiding Heroes. Saving Lives.",
  description: "AI-powered emergency response platform for ambulance, police, and fire services",
  manifest: "/manifest.webmanifest",
  appleWebApp: {
    capable: true,
    statusBarStyle: "black-translucent",
    title: "SARATHI",
  },
  icons: {
    icon: "/favicon.ico",
    shortcut: "/favicon.ico",
    apple: "/sarathi-192.png",
  },
};

export const viewport: Viewport = { width: "device-width", initialScale: 1, themeColor: "#087f83" };

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <head>
        {process.env.NEXT_PUBLIC_GOOGLE_MAPS_KEY && <script async src={`https://maps.googleapis.com/maps/api/js?key=${process.env.NEXT_PUBLIC_GOOGLE_MAPS_KEY}&libraries=places,routes,marker`} />}
      </head>
      <body
        className={`antialiased bg-gray-950 text-white`}
      >
        <LanguageProvider>
          <div className="relative z-10">
            <Navbar />
            {process.env.NEXT_PUBLIC_SARATHI_DEMO==='1'&&<div role="status" className="bg-amber-100 text-amber-950 px-4 py-2 text-center font-semibold text-sm">LOCAL DEMO ONLY — synthetic accounts and facilities. No real emergency dispatch.</div>}
            {children}
            <InstallAppButton />
          </div>
        </LanguageProvider>
      </body>
    </html>
  );
}
