const { VALID_STACKS, VALID_LEVELS } = require("./types");

const DEFAULT_LOG_API_URL = "http://4.224.186.213/evaluation-service/logs";

let loggerConfig = null;

function initLogger(config) {
  if (!config || !config.accessToken || config.accessToken.trim() === "") {
    throw new Error("accessToken is required to initialise logger.");
  }
  loggerConfig = {
    accessToken: config.accessToken.trim(),
    logApiUrl: (config.logApiUrl || DEFAULT_LOG_API_URL).trim(),
  };
}

async function Log(stack, level, pkg, message) {
  if (!loggerConfig) {
    process.stderr.write("[Logger] Call initLogger() before using Log().\n");
    return null;
  }

  if (!VALID_STACKS.includes(stack)) {
    process.stderr.write(`[Logger] Invalid stack: "${stack}"\n`);
    return null;
  }

  if (!VALID_LEVELS.includes(level)) {
    process.stderr.write(`[Logger] Invalid level: "${level}"\n`);
    return null;
  }

  if (!message || message.trim() === "") {
    process.stderr.write("[Logger] Message cannot be empty.\n");
    return null;
  }

  const payload = {
    stack,
    level,
    package: pkg,
    message: message.trim().slice(0, 48),
  };

  try {
    const response = await fetch(loggerConfig.logApiUrl, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${loggerConfig.accessToken}`,
      },
      body: JSON.stringify(payload),
    });

    if (!response.ok) {
      const errText = await response.text();
      process.stderr.write(`[Logger] API error ${response.status}: ${errText}\n`);
      return null;
    }

    return await response.json();
  } catch (error) {
    process.stderr.write(`[Logger] Network error: ${error.message}\n`);
    return null;
  }
}

module.exports = { initLogger, Log };
