/** Runs once when a server starts. A missing database never stops the shop. */
export async function register() {
  if (process.env.NEXT_RUNTIME === "nodejs" && process.env.DATABASE_URL) {
    const { databaseIsUp } = await import("./lib/db");
    await databaseIsUp(); // applies the migrations
    const { loadShippedFigures } = await import("./lib/marketing/shipped");
    await loadShippedFigures();
    const { startHourlyJobs } = await import("./lib/orders/hourly");
    startHourlyJobs();
    refreshPagesOnceListening();
  }
}

/** Pages come from the build, which has no database: /api/health refreshes them. */
function refreshPagesOnceListening(triesLeft = 20) {
  setTimeout(() => {
    fetch(`http://127.0.0.1:${process.env.PORT ?? 3000}/api/health`).catch(() => {
      if (triesLeft > 1) refreshPagesOnceListening(triesLeft - 1);
    });
  }, 500).unref();
}
