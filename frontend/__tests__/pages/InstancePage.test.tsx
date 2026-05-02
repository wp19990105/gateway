import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { setupServer } from "msw/node";
import InstancePage from "../../src/pages/InstancePage";

const server = setupServer(
  http.get("/api/admin/instances", () =>
    HttpResponse.json([
      {
        id: 1,
        name: "My Instance",
        upstream_id: 1,
        auth_mode: "fixed",
        enabled: true,
        path_prefix: "abc123",
        created_at: "2025-01-01T00:00:00Z",
      },
    ])
  ),
  http.get("/api/admin/upstreams", () =>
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

describe("InstancePage", () => {
  it("renders the create button", async () => {
    render(<InstancePage />);
    expect(screen.getByText("创建网关实例")).toBeInTheDocument();
  });

  it("renders table with instance data", async () => {
    render(<InstancePage />);

    await waitFor(() => {
      expect(screen.getByText("My Instance")).toBeInTheDocument();
    });
    expect(screen.getByText("固定 Key")).toBeInTheDocument();
    expect(screen.getByText("启用")).toBeInTheDocument();
  });

  it("opens modal when create button is clicked", async () => {
    render(<InstancePage />);

    await userEvent.click(screen.getByText("创建网关实例"));

    expect(screen.getByText("创建实例")).toBeInTheDocument();
    expect(screen.getByLabelText("名称")).toBeInTheDocument();
  });

  it("shows error message when API fails", async () => {
    server.use(
      http.get("/api/admin/instances", () =>
        HttpResponse.json({ error: "Internal server error" }, { status: 500 })
      )
    );

    render(<InstancePage />);

    await waitFor(() => {
      expect(screen.getByText("加载失败")).toBeInTheDocument();
    });
  });
});
