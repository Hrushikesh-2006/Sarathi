import type { Metadata } from "next";
import "./globals.css";
import { Navbar } from "@/components/shared";
import { LanguageProvider } from "@/components/shared/LanguageProvider";
import { SpaceBackdrop } from "@/components/shared/SpaceBackdrop";
import { InstallAppButton } from "@/components/pwa/InstallAppButton";

export const metadata: Metadata = {
  title: "SARATHI - Emergency Navigation System",
  description: "AI-powered emergency response platform for ambulance, police, and fire services",
  manifest: "/manifest.webmanifest",
  viewport: "width=device-width, initial-scale=1",
  appleWebApp: {
    capable: true,
    statusBarStyle: "black-translucent",
    title: "SARATHI",
  },
  icons: {
    icon: "/favicon.ico",
    shortcut: "/favicon.ico",
    apple: "/favicon.ico",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <head>
        {process.env.NEXT_PUBLIC_GOOGLE_MAPS_KEY && <script async src={`https://maps.googleapis.com/maps/api/js?key=${process.env.NEXT_PUBLIC_GOOGLE_MAPS_KEY}&libraries=places,routes,marker`} />}
        <meta name="theme-color" content="#991b1b" />
      </head>
      <body
        className={`antialiased bg-gray-950 text-white overflow-x-hidden`}
      >
        <LanguageProvider>
          <SpaceBackdrop />
          <div className="relative z-10">
            <Navbar />
            {children}
            <InstallAppButton />
          </div>
        </LanguageProvider>
      </body>
    </html>
  );
}
