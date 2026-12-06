import type { Metadata, Viewport } from "next";
import { Anek_Devanagari, Anek_Telugu, Manrope } from "next/font/google";
import { Providers } from "@/components/providers";
import "./globals.css";

const manrope = Manrope({ variable: "--font-manrope", subsets: ["latin"], display: "swap" });
const anekTelugu = Anek_Telugu({ variable: "--font-anek-telugu", subsets: ["telugu"], axes: ["wdth"], display: "swap" });
const anekDeva = Anek_Devanagari({ variable: "--font-anek-deva", subsets: ["devanagari"], axes: ["wdth"], display: "swap" });

export const metadata: Metadata = {
  title: {
    default: "CampusLift: shared bike rides for students",
    template: "%s · CampusLift",
  },
  description:
    "Verified students share the rides they already make. Pick a pin on their route, see the time and estimated cost, and request the seat.",
  applicationName: "CampusLift",
  openGraph: {
    title: "CampusLift: shared bike rides for students",
    description: "Book a seat on a ride already going your way.",
    type: "website",
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: [
    { media: "(prefers-color-scheme: dark)", color: "#131a2c" },
    { media: "(prefers-color-scheme: light)", color: "#f6f2ec" },
  ],
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      suppressHydrationWarning
      className={`${manrope.variable} ${anekTelugu.variable} ${anekDeva.variable} h-full antialiased`}
    >
      <body className="flex min-h-full flex-col">
        <a
          href="#main"
          className="sign fixed top-2 left-2 z-[100] -translate-y-24 rounded-full bg-mauve px-4 py-2 text-navy focus:translate-y-0"
        >
          Skip to content
        </a>
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
