import type { Metadata, Viewport } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: {
    default: "VertiShop — Shop While You Scroll",
    template: "%s | VertiShop",
  },
  description:
    "Discover products through short vertical videos from your favorite independent merchants. Shop, like, and share — all in the feed.",
  manifest: "/manifest.json",
  appleWebApp: {
    capable: true,
    statusBarStyle: "black-translucent",
    title: "VertiShop",
  },
  openGraph: {
    type: "website",
    siteName: "VertiShop",
    title: "VertiShop — Shop While You Scroll",
    description:
      "Discover products through short vertical videos from independent merchants.",
  },
  twitter: {
    card: "summary_large_image",
    title: "VertiShop — Shop While You Scroll",
    description:
      "Discover products through short vertical videos from independent merchants.",
  },
  icons: {
    icon: [
      { url: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
      { url: "/icons/icon-512.png", sizes: "512x512", type: "image/png" },
    ],
    apple: [
      { url: "/icons/apple-touch-icon.png", sizes: "180x180" },
    ],
  },
};

export const viewport: Viewport = {
  themeColor: "#7c3aed",
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
  userScalable: false,
  viewportFit: "cover",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className="h-full">
      <body className="h-full bg-slate-950 text-white antialiased">
        {children}
        <script
          dangerouslySetInnerHTML={{
            __html: `
              if ('serviceWorker' in navigator) {
                window.addEventListener('load', function() {
                  navigator.serviceWorker.register('/sw.js', { scope: '/' })
                    .then(function(reg) {
                      console.log('[VertiShop] Service Worker registered, scope:', reg.scope);
                    })
                    .catch(function(err) {
                      console.warn('[VertiShop] Service Worker registration failed:', err);
                    });
                });
              }
            `,
          }}
        />
      </body>
    </html>
  );
}
