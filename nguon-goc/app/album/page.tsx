import SportsApp from "../sports-app";

export default async function Page({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = await searchParams;
  const query = new URLSearchParams();
  for (const key of ["bo", "club", "view", "focus"]) {
    const raw = params?.[key];
    const value = Array.isArray(raw) ? raw[0] : raw;
    if (value && /^[a-z0-9-]{1,64}$/.test(value)) query.set(key, value);
  }
  return (
    <SportsApp
      initial="album"
      initialSearch={query.size ? "?" + query.toString() : ""}
    />
  );
}
