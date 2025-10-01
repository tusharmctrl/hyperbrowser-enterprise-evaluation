import dotenv from "dotenv";
import chalk from "chalk";
import HyperAgent from "@hyperbrowser/agent";
import { existsSync } from "fs";
import { rm } from "fs/promises";

dotenv.config();

// ===== Configuration =====
const CONFIG = {
  browser: {
    channel: "chrome",
    headless: false,
    device: "iPhone 14 Pro Max",
  },
  agent: {
    debug: false,
    browserProvider: "Hyperbrowser",
    clientType: "mobile",
    apiKey: process.env.HYPERBROWSER_API_KEY,
  },
  hyperbrowser: {
    sessionConfig: {
      enableWebRecording: true,
      useStealth: true,
      operatingSystems: ["windows"],
      device: ["desktop"],
      locales: ["en"],
      screen: {
        width: 1920,
        height: 1080,
      },
      region: "us-east",
      proxyCountry: "GB",
      useUltraStealth: true,
      useProxy: true,
      solveCaptchas: true,
    },
  },
};

// ===== Task Templates =====
const TASKS = {
  helpSupport: (site) => `
    # ${site} Help & Support Flow Evaluation
    Go to ${site} and perform every help & support related operation:
    - Find their help & support section
    - Try to find answers to common questions in FAQs
    - Find contact numbers, emails, etc.
    - Find live chat option and interact with them
    - Ask query like "I need to verify my account"
    - Perform all other help-related operations
  `,

  registration: (site) => `
    # ${site} Registration Flow Evaluation
    Perform registration on ${site}:
    - Identify the registration section
    - Fill in the required fields with invalid data first
    - Then fill with valid data
    - Complete the entire registration process
    - Evaluate UX/UI throughout the process
    - Provide summary of UX, UI, and improvement suggestions
  `,
};

// ===== Utility Functions =====
const logger = {
  info: (msg) => console.log(chalk.blue.bold(`[INFO] ${msg}`)),
  success: (msg) => console.log(chalk.green.bold(`[SUCCESS] ${msg}`)),
  error: (msg) => console.error(chalk.red.bold(`[ERROR] ${msg}`)),
  separator: () => console.log(chalk.gray("=".repeat(60))),

  agentOutput: (output) => {
    console.log("\n" + chalk.cyan.bold("===== AGENT OUTPUT ====="));
    console.dir(output, { depth: null, colors: true });
    console.log(chalk.cyan.bold("========================") + "\n");
  },

  step: (step) => {
    console.log("\n" + chalk.magenta.bold("===== STEP ====="));
    console.dir(step, { depth: null, colors: true });
    console.log(chalk.magenta.bold("================") + "\n");
  },

  result: (result) => {
    logger.separator();
    console.log(chalk.green.bold("\n=� FINAL RESULT:"));
    console.log(chalk.white(result.output));
    logger.separator();
  },
};

async function cleanupTempDir(dirPath) {
  try {
    if (existsSync(dirPath)) {
      await rm(dirPath, { recursive: true, force: true });
      logger.info(`Cleaned up temp directory: ${dirPath}`);
    }
  } catch (error) {
    logger.error(`Failed to cleanup temp directory: ${error.message}`);
  }
}

// ===== Main Function =====
async function runHyperBrowserTest(
  taskType = "helpSupport",
  site = "dream11.com"
) {
  let context;
  let tempUserDataDir;

  try {
    logger.info("Initializing HyperAgent...");

    // Initialize agent
    const agent = new HyperAgent({
      debug: CONFIG.agent.debug,
      browserProvider: CONFIG.agent.browserProvider,
      clientType: CONFIG.agent.clientType,
      hyperbrowserConfig: CONFIG.hyperbrowser,
    });

    logger.success("HyperAgent initialized");

    logger.success("Browser context launched");

    // Select and execute task
    const task = TASKS[taskType]?.(site);
    if (!task) {
      throw new Error(`Unknown task type: ${taskType}`);
    }

    logger.info(`Executing task: ${taskType} for ${site}`);
    logger.separator();

    const result = await agent.executeTask(task, {
      debugOnAgentOutput: (agentOutput) => logger.agentOutput(agentOutput),
      onStep: (step) => logger.step(step),
    });

    logger.result(result);
    logger.success("Test completed successfully!");

    return result;
  } catch (error) {
    logger.error(`Test failed: ${error.message}`);
    console.error(error);
    throw error;
  } finally {
    // Cleanup
    if (context) {
      try {
        await context.close();
        logger.info("Browser context closed");
      } catch (error) {
        logger.error(`Failed to close context: ${error.message}`);
      }
    }

    if (tempUserDataDir) {
      await cleanupTempDir(tempUserDataDir);
    }
  }
}

// ===== Execute =====
(async () => {
  try {
    // Example 1: Help & Support flow for dream11
    await runHyperBrowserTest("registration", "boylesports.com");

    // Example 2: Registration flow (uncomment to use)
    // await runHyperBrowserTest("registration", "bluffbet.com");
  } catch (error) {
    logger.error("Script execution failed");
    process.exit(1);
  }
})();
