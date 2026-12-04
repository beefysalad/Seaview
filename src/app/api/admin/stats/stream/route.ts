import { dashboardSnapshot } from "@/lib/admin/stats";

export const maxDuration = 60;

export async function GET(request: Request) {
  const encoder = new TextEncoder();
  let stop = () => {};
  const stream = new ReadableStream<Uint8Array>({
    start(controller) {
      let closed = false;
      let busy = false;
      let timer: ReturnType<typeof setTimeout> | undefined;
      const lifetime = setTimeout(() => stop(), 55_000);
      stop = () => {
        if (closed) return;
        closed = true; clearTimeout(timer); clearTimeout(lifetime);
        request.signal.removeEventListener("abort", stop);
        try { controller.close(); } catch { /* Reader already canceled. */ }
      };
      const send = (event: string, data: unknown) => {
        if (!closed) controller.enqueue(encoder.encode(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`));
      };
      const tick = async () => {
        if (closed || busy) return;
        busy = true;
        try { send("snapshot", await dashboardSnapshot()); }
        catch { send("unavailable", { error: "Updates interrupted. Reconnecting…" }); }
        finally { busy = false; if (!closed) timer = setTimeout(() => void tick(), 2000); }
      };
      request.signal.addEventListener("abort", stop, { once: true });
      if (request.signal.aborted) { stop(); return; }
      controller.enqueue(encoder.encode("retry: 2000\n\n"));
      // Let EventSource reconnect with a fresh snapshot before a hosting timeout.
      void tick();
    },
    cancel() { stop(); },
  });
  return new Response(stream, { headers: { "Content-Type": "text/event-stream", "Cache-Control": "no-cache, no-store, no-transform", "X-Accel-Buffering": "no" } });
}
