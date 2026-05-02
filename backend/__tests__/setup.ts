import { initDB } from "../src/db.js";
import { initClickHouse } from "../src/clickhouse.js";

await initDB();

// Retry ClickHouse init — container may still be starting on first run
for (let attempt = 1; attempt <= 5; attempt++) {
  try {
    await initClickHouse();
    break;
  } catch (err) {
    if (attempt === 5) throw err;
    await new Promise((r) => setTimeout(r, 2000));
  }
}
