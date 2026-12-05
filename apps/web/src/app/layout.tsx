import type { Metadata } from "next";
import { headers } from "next/headers";
import { Inter, JetBrains_Mono } from "next/font/google";
import "./globals.css";
import "./theme.css";
import "./hljs.css";
import { Navbar } from "@/components/Navbar";
import { Footer } from "@/components/Footer";
import { OnboardingGuard } from "@/components/OnboardingGuard";
import { QueryProvider } from "@/components/QueryProvider";
import { InstanceThemeProvider } from "@/components/InstanceThemeProvider";
import { Suspense } from "react";
import { PostHogProvider } from "@/components/PostHogProvider";
import { DefaultField } from "@/components/Backgrounds/RouteFields";

const inter = Inter({
  subsets: ["latin"],
  variable: "--font-body",
});

const jetBrainsMono = JetBrains_Mono({
  subsets: ["latin"],
  variable: "--font-mono",
});

export async function generateMetadata(): Promise<Metadata> {
  try {
    const hdrs = await headers();
    const host = hdrs.get("host") || "localhost:4000";
    const proto = hdrs.get("x-forwarded-proto") || "http";
    const base = `${proto}://${host}`;
    // Public summary only — /api/settings is auth-gated and spams 401 in SSR.
    const res = await fetch(`${base}/api/public/instance`, { cache: "no-store" });
    if (!res.ok) {
      return {
        title: "x-log",
        description: "A federated blog platform built on ActivityPub",
      };
    }
    const settings = (await res.json()) as {
      instance_name: string;
      instance_description: string | null;
      instance_domain: string;
    };
    return {
      title: settings.instance_name || "x-log",
      description:
        settings.instance_description || "A federated blog platform built on ActivityPub",
      openGraph: {
        title: settings.instance_name || "x-log",
        description: settings.instance_description || undefined,
        siteName: settings.instance_name || "x-log",
        url: settings.instance_domain ? `https://${settings.instance_domain}` : undefined,
        type: "website",
      },
      twitter: {
        card: "summary",
        title: settings.instance_name || "x-log",
        description: settings.instance_description || undefined,
      },
    };
  } catch {
    return {
      title: "x-log",
      description: "A federated blog platform built on ActivityPub",
    };
  }
}

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className="h-full" suppressHydrationWarning>
      <body
        className={`${inter.variable} ${jetBrainsMono.variable} min-h-full bg-background text-foreground font-sans antialiased transition-colors`}
      >
        <InstanceThemeProvider>
          <OnboardingGuard>
            <QueryProvider>
              <Suspense fallback={null}>
                <PostHogProvider>
                  <div className="relative z-0 flex min-h-dvh flex-col">
                    <DefaultField />
                    <Navbar />
                    <div className="flex min-h-0 w-full min-w-0 flex-1 flex-col overflow-x-clip">
                      {children}
                    </div>
                    <Footer />
                  </div>
                </PostHogProvider>
              </Suspense>
            </QueryProvider>
          </OnboardingGuard>
        </InstanceThemeProvider>
      </body>
    </html>
  );
}
