const VALID_STACKS = ["backend", "frontend"];

const VALID_LEVELS = ["debug", "info", "warn", "error", "fatal"];

const VALID_PACKAGES = [
  "cache", "controller", "cron_job", "db", "domain",
  "handler", "repository", "route", "service",
  "auth", "config", "middleware", "utils",
  "api", "component", "hook", "page", "state", "style",
];

module.exports = { VALID_STACKS, VALID_LEVELS, VALID_PACKAGES };
