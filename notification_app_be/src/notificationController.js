const { Log } = require("logging_middleware");
const { getTopNotifications } = require("./priorityQueue");

const BASE_URL = "http://4.224.186.213/evaluation-service";

async function fetchNotifications(token) {
  await Log("backend", "info", "service", "Fetching notifications from server");

  const response = await fetch(`${BASE_URL}/notifications`, {
    method: "GET",
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
    },
  });

  if (!response.ok) {
    const errText = await response.text();
    await Log("backend", "error", "service", `Notification fetch failed: ${response.status}`);
    throw new Error(`Notifications API error: ${response.status} ${errText}`);
  }

  const data = await response.json();
  await Log("backend", "info", "service", `Fetched ${data.notifications.length} notifications`);
  return data.notifications;
}

async function getTopNotificationsHandler(req, res) {
  const token = process.env.ACCESS_TOKEN;
  const topN = Math.min(parseInt(req.query.n) || 10, 20);

  await Log("backend", "info", "controller", `GET /notifications/top n=${topN}`);

  try {
    const notifications = await fetchNotifications(token);
    const topNotifications = getTopNotifications(notifications, topN);

    await Log("backend", "info", "controller", `Returning ${topNotifications.length} notifications`);

    res.status(200).json({
      success: true,
      total: notifications.length,
      topN,
      notifications: topNotifications,
    });

  } catch (error) {
    await Log("backend", "fatal", "controller", `Top notifications failed`.slice(0, 48));

    res.status(500).json({
      success: false,
      error: "Failed to fetch notifications",
      details: error.message,
    });
  }
}

async function getAllNotificationsHandler(req, res) {
  const token = process.env.ACCESS_TOKEN;

  await Log("backend", "info", "controller", "GET /notifications requested");

  try {
    const notifications = await fetchNotifications(token);

    res.status(200).json({
      success: true,
      total: notifications.length,
      notifications,
    });

  } catch (error) {
    await Log("backend", "fatal", "controller", `Get all notifications failed`.slice(0, 48));

    res.status(500).json({
      success: false,
      error: "Failed to fetch notifications",
      details: error.message,
    });
  }
}

module.exports = { getTopNotificationsHandler, getAllNotificationsHandler };
