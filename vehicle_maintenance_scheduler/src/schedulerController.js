const { Log } = require("logging_middleware");
const { fetchDepots, fetchVehicles } = require("./testServerClient");
const { scheduleOptimalTasks } = require("./knapsack");

async function getSchedule(req, res) {
  const token = process.env.ACCESS_TOKEN;

  await Log("backend", "info", "controller", "GET /schedule requested");

  try {
    const [depots, vehicles] = await Promise.all([
      fetchDepots(token),
      fetchVehicles(token),
    ]);

    await Log("backend", "debug", "controller", `${depots.length} depots, ${vehicles.length} tasks`);

    const schedules = [];

    for (const depot of depots) {
      await Log("backend", "debug", "cron_job", `Scheduling depot=${depot.ID} budget=${depot.MechanicHours}h`);

      const { selectedTasks, totalImpact, hoursUsed } = scheduleOptimalTasks(vehicles, depot.MechanicHours);

      await Log("backend", "info", "cron_job", `Depot=${depot.ID} tasks=${selectedTasks.length} impact=${totalImpact}`);

      schedules.push({
        depotID: depot.ID,
        mechanicHoursBudget: depot.MechanicHours,
        mechanicHoursUsed: hoursUsed,
        totalImpactScore: totalImpact,
        scheduledTasks: selectedTasks,
      });
    }

    await Log("backend", "info", "controller", `Schedule done for ${schedules.length} depots`);

    res.status(200).json({
      success: true,
      totalDepots: schedules.length,
      schedules,
    });

  } catch (error) {
    await Log("backend", "fatal", "controller", `Schedule failed: ${error.message}`.slice(0, 48));

    res.status(500).json({
      success: false,
      error: "Failed to compute maintenance schedule",
      details: error.message,
    });
  }
}

module.exports = { getSchedule };
