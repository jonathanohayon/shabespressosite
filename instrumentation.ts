/** Runs once when a server starts. A missing database never stops the shop. */
export async function register() {
  if (process.env.NEXT_RUNTIME === "nodejs" && process.env.DATABASE_URL) {
    const { databaseIsUp } = await import("./lib/db");
    await databaseIsUp(); // applies the migrations
    const { startCleanup } = await import("./lib/orders/cleanup");
    startCleanup();
  }
}
