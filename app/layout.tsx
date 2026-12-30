import type { Metadata, Viewport } from "next";
import { Mona_Sans } from "next/font/google";
import "./globals.css";
import { AppShell } from "@/src/components/shell/AppShell";
import { InstallPrompt } from "@/src/components/shell/InstallPrompt";
import { LogoMark } from "@/src/components/shell/Logo";
import { RegisterServiceWorker } from "@/src/components/shell/RegisterServiceWorker";
import { Providers } from "@/src/components/ui/Providers";
import { getSession } from "@/src/server/auth/dal";
import { unreadCount } from "@/src/server/notifications/queries";

// Una sola familia con eje de ancho: el texto va normal; los títulos y las cifras, más anchos (`font-title`, `font-number`).
const mona = Mona_Sans({ subsets: ["latin"], axes: ["wdth"], variable: "--font-mona", display: "swap" });

export const metadata: Metadata = {
  title: { default: "El Bravo", template: "%s · El Bravo" },
  description: "Entrená con tus amigos, sumá puntos y competí por temporadas.",
  applicationName: "El Bravo",
  appleWebApp: { capable: true, statusBarStyle: "black-translucent", title: "El Bravo" },
  icons: {
    icon: [
      { url: "/icons/icon.svg", type: "image/svg+xml" },
      { url: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
    ],
    apple: [{ url: "/icons/apple-touch-icon.png", sizes: "180x180" }],
  },
  formatDetection: { telephone: false },
};

export const viewport: Viewport = {
  themeColor: "#1f2221",
  // El meta color-scheme va a mano en <head> ("only dark": Next no acepta ese valor acá).
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const session = await getSession();
  const unreadNotifications = session ? await unreadCount(session.id).catch(() => 0) : 0;
  return (
    <html lang="es-AR" className={`${mona.variable} dark`} style={{ colorScheme: "only dark" }}>
      <head>
        <meta name="color-scheme" content="only dark" />
      </head>
      <body className="min-h-dvh bg-bg font-sans text-fg">
        {/* La apertura de la app instalada: solo CSS, ver `.opening` en globals.css. */}
        <div className="opening" aria-hidden="true">
          <span className="opening-key">
            <LogoMark className="opening-mark" />
          </span>
        </div>
        <Providers>
          <AppShell
            user={session ? { id: session.id, name: session.name, photoUrl: session.photoUrl, unreadNotifications, timezone: session.timezone } : null}
          >
            {children}
          </AppShell>
          <InstallPrompt />
        </Providers>
        <RegisterServiceWorker />
      </body>
    </html>
  );
}
