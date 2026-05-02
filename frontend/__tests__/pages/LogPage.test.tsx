import { render, screen, waitFor } from "@testing-library/react";
import { http, HttpResponse } from "msw";
import { setupServer } from "msw/node";
import LogPage from "../../src/pages/LogPage";

const server = setupServer(
  http.get("/api/admin/logs", () =>
    HttpResponse.json({
      items: [
        {
          timestamp: "2025-01-01T00:00:00Z",
          method: "POST",
          path: "/v1/chat/completions",
          upstream_name: "OpenAI",
          status_code: 200,
          latency_ms: 150,
          client_ip: "127.0.0.1",
          request_body: '{"model":"gpt-4"}',
          response_body: '{"choices":[]}',
          error_msg: "",
        },
      ],
      total: 1,
      page: 1,
      page_size: 20,
    })
  ),
  http.get("/api/admin/instances", () =>
    HttpResponse.json([
      { id: 1, name: "OpenAI", protocol: "openai" },
    ])
  )
);

beforeAll(() => {
  server.listen({ onUnhandledRequest: "bypass" });
  Object.defineProperty(window, "matchMedia", {
    value: (q: string) => ({
      matches: false,
      media: q,
      addEventListener: () => {},
      removeEventListener: () => {},
    }),
  });
});
afterEach(() => server.resetHandlers());
afterAll(() => server.close());

describe("LogPage", () => {
  it("renders date picker inputs", () => {
    render(<LogPage />);

    expect(screen.getByPlaceholderText("Start date")).toBeInTheDocument();
    expect(screen.getByPlaceholderText("End date")).toBeInTheDocument();
    expect(screen.getByPlaceholderText("路径模糊搜索")).toBeInTheDocument();
  });

  it("renders log data after fetch", async () => {
    render(<LogPage />);

    await waitFor(() => {
      expect(screen.getByText("POST")).toBeInTheDocument();
    });
    expect(screen.getByText("/v1/chat/completions")).toBeInTheDocument();
  });

  it("shows error message when logs API fails", async () => {
    server.use(
      http.get("/api/admin/logs", () =>
        HttpResponse.json({ error: "Internal server error" }, { status: 500 })
      )
    );

    render(<LogPage />);

    await waitFor(() => {
      expect(screen.getByText("加载失败")).toBeInTheDocument();
    });
  });
});
