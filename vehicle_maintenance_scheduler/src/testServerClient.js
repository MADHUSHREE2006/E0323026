const { Log } = require("logging_middleware");

const BASE_URL = "http://4.224.186.213/evaluation-service";

async function fetchDepots(token) {
  await Log("backend", "info", "service", "Fetching depots from test server");

  const response = await fetch(`${BASE_URL}/depots`, {
    method: "GET",
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
    },
  });

  if (!response.ok) {
    const errText = await response.text();
    await Log("backend", "error", "service", `Depot fetch failed: ${response.status}`);
    throw new Error(`Depot API error: ${response.status} ${errText}`);
  }

  const data = await response.json();
  await Log("backend", "info", "service", `Fetched ${data.depots.length} depots`);
  return data.depots;
}

async function fetchVehicles(token) {
  await Log("backend", "info", "service", "Fetching vehicles from test server");

  const response = await fetch(`${BASE_URL}/vehicles`, {
    method: "GET",
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
    },
  });

  if (!response.ok) {
    const errText = await response.text();
    await Log("backend", "error", "service", `Vehicle fetch failed: ${response.status}`);
    throw new Error(`Vehicles API error: ${response.status} ${errText}`);
  }

  const data = await response.json();
  await Log("backend", "info", "service", `Fetched ${data.vehicles.length} vehicles`);
  return data.vehicles;
}

module.exports = { fetchDepots, fetchVehicles };
