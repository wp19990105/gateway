async function globalSetup() {
  const backendUrl = process.env.API_BASE_URL || "http://backend:8000";
  const mockUrl = process.env.MOCK_UPSTREAM_URL || "http://mock-upstream:8090";

  // Wait for backend health
  for (let i = 0; i < 60; i++) {
    try {
      const res = await fetch(`${backendUrl}/health`);
      if (res.ok) {
        console.log("Backend is healthy");
        break;
      }
    } catch {
      // not ready yet
    }
    if (i === 59) throw new Error("Backend did not become healthy");
    await new Promise((r) => setTimeout(r, 1000));
  }

  // Wait for mock upstream
  for (let i = 0; i < 30; i++) {
    try {
      const res = await fetch(`${mockUrl}/__control/health`);
      if (res.ok) {
        console.log("Mock upstream is healthy");
        break;
      }
    } catch {
      // not ready yet
    }
    if (i === 29) throw new Error("Mock upstream did not become healthy");
    await new Promise((r) => setTimeout(r, 1000));
  }

  console.log("All services ready");
}

export default globalSetup;
