/** テスト用の「にせのAI API」。本物のAPIキーや通信は使わない */
import http from "node:http";
import type { AddressInfo } from "node:net";

export type MockMode = "ok" | "401" | "403" | "429" | "500" | "400" | "slow" | "badjson" | "nojson" | "empty";

export interface Mock {
  baseUrl: string;
  hits: number;
  mode: MockMode;
  lastBody: any;
  lastHeaders: http.IncomingHttpHeaders;
  close: () => Promise<void>;
}

export async function startMock(): Promise<Mock> {
  const mock: Mock = { baseUrl: "", hits: 0, mode: "ok", lastBody: null, lastHeaders: {}, close: async () => {} };
  const server = http.createServer((req, res) => {
    let raw = "";
    req.on("data", (c) => (raw += c));
    req.on("end", () => {
      mock.hits++;
      mock.lastHeaders = req.headers;
      try { mock.lastBody = JSON.parse(raw || "{}"); } catch { mock.lastBody = null; }
      const send = (status: number, body: string, type = "application/json") => {
        res.writeHead(status, { "Content-Type": type });
        res.end(body);
      };
      const m = mock.mode;
      if (["401", "403", "429", "500", "400"].includes(m)) return send(Number(m), JSON.stringify({ error: "x" }));
      if (m === "nojson") return send(200, "<html>not json</html>", "text/html");
      if (m === "badjson") return send(200, JSON.stringify({ unexpected: true }));
      const reply = (text: string) => {
        if (req.url?.endsWith("/v1/messages")) {
          return send(200, JSON.stringify({ content: [{ type: "text", text }], usage: { input_tokens: 5, output_tokens: 3 } }));
        }
        return send(200, JSON.stringify({ choices: [{ message: { content: text } }], usage: { prompt_tokens: 12, completion_tokens: 7 } }));
      };
      if (m === "empty") return reply("   ");
      const last = mock.lastBody?.messages?.at(-1)?.content ?? "";
      const roles = (mock.lastBody?.messages ?? []).map((x: any) => x.role).join(",");
      if (m === "slow") return void setTimeout(() => reply("遅い回答"), 1500);
      return reply(`回答:${String(last).slice(0, 20)}|roles=${roles}`);
    });
  });
  await new Promise<void>((r) => server.listen(0, "127.0.0.1", () => r()));
  mock.baseUrl = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  mock.close = () => new Promise((r) => { server.closeAllConnections?.(); server.close(() => r()); });
  return mock;
}
