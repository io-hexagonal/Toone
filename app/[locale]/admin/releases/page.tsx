import type { Metadata } from "next";
import { setRequestLocale } from "next-intl/server";
import ReleasesAdminPage from "@/components/admin/ReleasesAdminPage";

export const metadata: Metadata = {
  title: "Account",
  robots: { index: false, follow: false },
  referrer: "no-referrer",
};

export default async function Releases({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  return <ReleasesAdminPage />;
}
