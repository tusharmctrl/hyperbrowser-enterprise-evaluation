import dotenv from "dotenv";
import chalk from "chalk";
import { Hyperbrowser } from "@hyperbrowser/sdk";

dotenv.config();

// ===== Configuration =====
const CONFIG = {
  sessions: {
    count: 101,
    concurrency: 101,
    autoDestroyAfter: 2000, // 2 seconds
  },
  sessionConfig: {
    useProxy: true,
    acceptCookies: true,
    solveCaptchas: true,
    proxyCountry: "GB",
    operatingSystems: ["windows"],
    locales: ["en"],
    enableWebRecording: false,
  },
};

// ===== Logger =====
const logger = {
  info: (msg) => console.log(chalk.blue(`[INFO] ${msg}`)),
  success: (msg) => console.log(chalk.green(`[SUCCESS] ${msg}`)),
  error: (msg) => console.error(chalk.red(`[ERROR] ${msg}`)),
  session: (id, msg) => console.log(chalk.cyan(`[SESSION ${id}] ${msg}`)),
  separator: () => console.log(chalk.gray("=".repeat(80))),
};

// ===== Session Handler =====
class SessionHandler {
  constructor(id, hbClient) {
    this.id = id;
    this.hbClient = hbClient;
    this.session = null;
    this.status = "pending";
    this.startTime = null;
    this.endTime = null;
    this.error = null;
    this.destroyTimeout = null;
  }

  async create() {
    try {
      this.status = "creating";
      this.startTime = Date.now();
      logger.session(this.id, "Creating session...");

      this.session = await this.hbClient.sessions.create(CONFIG.sessionConfig);

      this.status = "active";
      logger.session(
        this.id,
        chalk.green(`Created - Session ID: ${this.session.id}`)
      );

      // Auto-destroy after configured time
      this.scheduleDestroy();

      return this.session;
    } catch (error) {
      this.status = "error";
      this.error = error.message;
      logger.session(this.id, chalk.red(`Creation failed: ${error.message}`));
      throw error;
    }
  }

  scheduleDestroy() {
    this.destroyTimeout = setTimeout(async () => {
      await this.destroy();
    }, CONFIG.sessions.autoDestroyAfter);

    logger.session(
      this.id,
      chalk.yellow(
        `Scheduled auto-destroy in ${CONFIG.sessions.autoDestroyAfter / 1000}s`
      )
    );
  }

  async destroy() {
    try {
      if (this.destroyTimeout) {
        clearTimeout(this.destroyTimeout);
      }

      if (this.session) {
        await this.hbClient.sessions.stop(this.session.id);
        this.status = "destroyed";
        this.endTime = Date.now();

        const duration = ((this.endTime - this.startTime) / 1000).toFixed(2);
        logger.session(this.id, chalk.green(`Destroyed after ${duration}s`));
      }
    } catch (error) {
      this.status = "failed";
      this.error = error.message;
      logger.session(this.id, chalk.red(`Destroy failed: ${error.message}`));
    }
  }

  getStats() {
    const duration = this.endTime
      ? ((this.endTime - this.startTime) / 1000).toFixed(2)
      : "N/A";

    return {
      id: this.id,
      sessionId: this.session?.id || "N/A",
      status: this.status,
      duration: `${duration}s`,
      error: this.error,
    };
  }
}

// ===== Session Manager =====
class SessionManager {
  constructor(hbClient, totalSessions, concurrency) {
    this.hbClient = hbClient;
    this.totalSessions = totalSessions;
    this.concurrency = concurrency;
    this.sessions = [];
    this.completed = 0;
    this.failed = 0;
  }

  async runSession(sessionId) {
    const handler = new SessionHandler(sessionId, this.hbClient);
    this.sessions.push(handler);

    try {
      await handler.create();
      // Session will auto-destroy after timeout
      // Wait for auto-destroy to complete
      await new Promise((resolve) =>
        setTimeout(resolve, CONFIG.sessions.autoDestroyAfter + 1000)
      );
      this.completed++;
    } catch (error) {
      this.failed++;
      await handler.destroy(); // Manual cleanup on error
    }

    return handler;
  }

  async runAllSessions() {
    logger.separator();
    logger.info(
      `Starting ${this.totalSessions} sessions with concurrency of ${this.concurrency}`
    );
    logger.info(
      `Each session will auto-destroy after ${
        CONFIG.sessions.autoDestroyAfter / 1000
      }s`
    );
    logger.separator();

    const startTime = Date.now();
    const batches = [];

    for (let i = 1; i <= this.totalSessions; i += this.concurrency) {
      const batch = [];
      const batchEnd = Math.min(i + this.concurrency - 1, this.totalSessions);

      for (let j = i; j <= batchEnd; j++) {
        batch.push(this.runSession(j));
      }

      logger.info(chalk.magenta(`Running batch: Sessions ${i}-${batchEnd}`));
      await Promise.allSettled(batch);
      batches.push(batch);
    }

    const endTime = Date.now();
    const totalDuration = ((endTime - startTime) / 1000).toFixed(2);

    this.printSummary(totalDuration);
  }

  printSummary(totalDuration) {
    logger.separator();
    console.log(chalk.bold.cyan("\n📊 SESSION SUMMARY\n"));

    console.log(chalk.white(`Total Sessions: ${this.totalSessions}`));
    console.log(chalk.green(`Completed: ${this.completed}`));
    console.log(chalk.red(`Failed: ${this.failed}`));
    console.log(chalk.blue(`Total Duration: ${totalDuration}s`));
    console.log(
      chalk.yellow(
        `Auto-Destroy Timeout: ${CONFIG.sessions.autoDestroyAfter / 1000}s`
      )
    );

    // Print failed sessions
    if (this.failed > 0) {
      console.log(chalk.red.bold("\n❌ Failed Sessions:"));
      this.sessions
        .filter((s) => s.status === "failed" || s.status === "error")
        .forEach((s) => {
          console.log(
            chalk.red(`  Session ${s.id}: ${s.error || "Unknown error"}`)
          );
        });
    }

    logger.separator();
  }

  getDetailedStats() {
    return this.sessions.map((s) => s.getStats());
  }
}

// ===== Main Execution =====
(async () => {
  try {
    // Initialize HyperBrowser client
    const hbClient = new Hyperbrowser({
      apiKey: process.env.HYPERBROWSER_API_KEY,
    });

    logger.info("HyperBrowser client initialized");

    // Create session manager
    const manager = new SessionManager(
      hbClient,
      CONFIG.sessions.count,
      CONFIG.sessions.concurrency
    );

    // Run all sessions
    await manager.runAllSessions();

    // Get detailed stats
    const stats = manager.getDetailedStats();
    console.log(chalk.cyan("\n📈 Detailed Stats:"));
    console.table(stats.slice(0, 10)); // Show first 10

    logger.success("All sessions completed!");
    process.exit(0);
  } catch (error) {
    logger.error(`Script failed: ${error.message}`);
    console.error(error);
    process.exit(1);
  }
})();
