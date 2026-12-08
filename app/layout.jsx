import "./globals.css";

import { AuthProvider } from "../components/auth/AuthProvider";
import AppShell from "../components/layout/AppShell";

export const metadata = {
  metadataBase: new URL("https://cvwriter.arx-app.com"),
  title: {
    default: "CV Writer | Create an ATS-friendly CV",
    template: "%s | CV Writer",
  },
  description:
    "Create, import, refine, save and export a professional, ATS-friendly CV for your next job application.",
  applicationName: "CV Writer",
  alternates: {
    canonical: "/",
  },
  openGraph: {
    type: "website",
    url: "/",
    siteName: "CV Writer",
    title: "CV Writer | Create an ATS-friendly CV",
    description:
      "Create, import and refine a professional CV designed for recruiters and applicant tracking systems.",
  },
  robots: {
    index: true,
    follow: true,
  },
  icons: {
    icon: "/brand-mark.svg",
  },
};

export default function RootLayout({ children }) {
  return (
    <html lang="en">
      <body>
        <AuthProvider>
          <AppShell>{children}</AppShell>
        </AuthProvider>
      </body>
    </html>
  );
}