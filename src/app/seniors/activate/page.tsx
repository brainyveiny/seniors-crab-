import type { Metadata } from "next";
import { SeniorsActivateClient } from "./SeniorsActivateClient";

export const metadata: Metadata = {
  title: "Activate your Seniors account",
  robots: { index: false, follow: false },
};

export default async function SeniorsActivatePage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = await searchParams;
  const token = typeof params.token === "string" ? params.token : "";
  return <SeniorsActivateClient token={token} />;
}
