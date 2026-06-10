function scheduleOptimalTasks(vehicles, budget) {
  const n = vehicles.length;

  if (n === 0 || budget <= 0) {
    return { selectedTasks: [], totalImpact: 0, hoursUsed: 0 };
  }

  const dp = Array.from({ length: n + 1 }, () => new Array(budget + 1).fill(0));

  for (let i = 1; i <= n; i++) {
    const task = vehicles[i - 1];
    for (let w = 0; w <= budget; w++) {
      dp[i][w] = dp[i - 1][w];
      if (task.Duration <= w) {
        const withTask = dp[i - 1][w - task.Duration] + task.Impact;
        if (withTask > dp[i][w]) {
          dp[i][w] = withTask;
        }
      }
    }
  }

  const selectedTasks = [];
  let remaining = budget;

  for (let i = n; i >= 1; i--) {
    if (dp[i][remaining] !== dp[i - 1][remaining]) {
      const task = vehicles[i - 1];
      selectedTasks.push({
        TaskID: task.TaskID,
        Duration: task.Duration,
        Impact: task.Impact,
      });
      remaining -= task.Duration;
    }
  }

  return {
    selectedTasks,
    totalImpact: dp[n][budget],
    hoursUsed: budget - remaining,
  };
}

module.exports = { scheduleOptimalTasks };
