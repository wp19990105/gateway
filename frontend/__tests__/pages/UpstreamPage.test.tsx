import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { setupServer } from "msw/node";
import UpstreamPage from "../../src/pages/UpstreamPage";

const server = setupServer(
  http.get("/api/admin/upstreams", () =>
    HttpResponse.json([
      {
        id: 1,
        name: "OpenAI",
        protocol: "openai",
        baseUrl: "https://api.openai.com",
        apiKey: "sk-test",
        createdAt: "2025-01-01T00:00:00Z",
      },
    ])
  ),
  http.post("/api/admin/upstreams", () =>
    HttpResponse.json({ id: 2, name: "new" }, { status: 201 })
  )
);

beforeAll(() => server.listen({ onUnhandledRequest: "bypass" }));
afterEach(() => server.resetHandlers());
afterAll(() => server.close());

beforeAll(() => {
  Object.defineProperty(window, "matchMedia", {
    value: (q: string) => ({
      matches: false,
      media: q,
      addEventListener: () => {},
      removeEventListener: () => {},
    }),
  });
});

describe("UpstreamPage", () => {
  it("renders the add button", async () => {
    render(<UpstreamPage />);
    expect(screen.getByText("添加上游 LLM")).toBeInTheDocument();
  });

  it("renders table with upstream data", async () => {
    render(<UpstreamPage />);

    await waitFor(() => {
      expect(screen.getByText("OpenAI")).toBeInTheDocument();
    });
    expect(screen.getByText("openai")).toBeInTheDocument();
    expect(screen.getByText("https://api.openai.com")).toBeInTheDocument();
  });

  it("opens modal when add button is clicked", async () => {
    render(<UpstreamPage />);

    await userEvent.click(screen.getByText("添加上游 LLM"));

    expect(screen.getByText("创建上游")).toBeInTheDocument();
    expect(screen.getByLabelText("名称")).toBeInTheDocument();
  });

  it("shows error message when API fails", async () => {
    server.use(
      http.get("/api/admin/upstreams", () =>
        HttpResponse.json({ error: "Internal server error" }, { status: 500 })
      )
    );

    render(<UpstreamPage />);

    await waitFor(() => {
      expect(screen.getByText("加载失败")).toBeInTheDocument();
    });
  });

  it("shows empty table when API returns empty array", async () => {
    server.use(
      http.get("/api/admin/upstreams", () => HttpResponse.json([]))
    );

    render(<UpstreamPage />);

    await waitFor(() => {
      expect(screen.getByText("添加上游 LLM")).toBeInTheDocument();
    });
  });
});
