import type { Metadata } from "next";
import { Fraunces, Geist, Geist_Mono } from "next/font/google";
import "./globals.css";

const sans = Geist({ subsets: ["latin"], variable: "--font-sans-app" });
const mono = Geist_Mono({ subsets: ["latin"], variable: "--font-mono-app" });
const serif = Fraunces({
  subsets: ["latin"],
  style: ["italic"],
  variable: "--font-serif-app",
});

export const metadata: Metadata = {
  title: "Echo · Course Feedback by Techademy",
  description:
    "Learners rate each module; the team sees how every trainer and module is doing.",
};

// Runs before the page paints, so there is no light/dark flash.
// Only the theme choice (light / dark / system) is stored on the device: nothing personal.
const themeScript = `(function(){try{var p=localStorage.getItem('echo-theme')||'system';var d=p==='dark'||(p==='system'&&window.matchMedia('(prefers-color-scheme: dark)').matches);document.documentElement.dataset.theme=d?'dark':'light';document.documentElement.dataset.themePref=p;}catch(e){document.documentElement.dataset.theme='dark';document.documentElement.dataset.themePref='system';}})();`;

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html
      lang="en"
      data-theme="dark"
      suppressHydrationWarning
      className={`${sans.variable} ${mono.variable} ${serif.variable}`}
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
      </head>
      <body className="min-h-dvh">{children}</body>
    </html>
  );
}
