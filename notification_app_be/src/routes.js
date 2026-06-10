const { Router } = require("express");
const { getTopNotificationsHandler, getAllNotificationsHandler } = require("./notificationController");

const router = Router();

router.get("/notifications", getAllNotificationsHandler);
router.get("/notifications/top", getTopNotificationsHandler);

module.exports = router;
