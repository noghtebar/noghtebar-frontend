import { redirect } from "next/navigation";

export default async function LegacyRegister({
  searchParams,
}: {
  searchParams: Promise<{ role?: string }>;
}) {
  const { role } = await searchParams;
  redirect(role === "driver" ? "/driver/app" : "/owner/app");
}
