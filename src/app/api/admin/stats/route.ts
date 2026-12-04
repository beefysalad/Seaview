import { dashboardSnapshot } from "@/lib/admin/stats";

export async function GET() {
  try { return Response.json(await dashboardSnapshot(), { headers: { "Cache-Control": "no-store" } }); }
  catch { return Response.json({ error: "Could not load dashboard statistics. Try again." }, { status: 503 }); }
}
