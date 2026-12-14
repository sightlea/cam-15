import { env } from "cloudflare:workers";
import { refreshFootball } from "../../lib/football-server";
import { vietnamDay } from "../../lib/rules";

export const dynamic = "force-dynamic";
const tool = {
  name: "refresh_football",
  description:
    "Cập nhật và kiểm tra lịch 48 giờ tới cùng kết quả cho các giải bóng đá và NBA trên Cảm.",
  inputSchema: { type: "object", properties: {}, additionalProperties: false },
};

export async function POST(req: Request) {
  const body = (await req.json().catch(() => null)) as {
    id?: unknown;
    method?: string;
    params?: { name?: string };
  } | null;
  const id = body?.id ?? null;
  const reply = (result: unknown) =>
    Response.json({ jsonrpc: "2.0", id, result });
  if (body?.method === "server/discover")
    return reply({
      supportedVersions: ["2026-07-28"],
      capabilities: { tools: {} },
    });
  if (body?.method === "tools/list") return reply({ tools: [tool] });
  if (body?.method === "tools/call" && body.params?.name === tool.name) {
    const db = (env as unknown as { DB: D1Database }).DB.withSession(
      "first-primary",
    );
    const now = Date.now();
    const leagues = await refreshFootball(db, now);
    const incomplete = leagues.some(
      (row) =>
        !row.refreshed ||
        row.error ||
        vietnamDay(row.refreshed) !== vietnamDay(now),
    );
    return reply({
      content: [{ type: "text", text: JSON.stringify({ leagues }) }],
      isError: incomplete,
    });
  }
  return Response.json({
    jsonrpc: "2.0",
    id,
    error: { code: -32601, message: "Method not found" },
  });
}
