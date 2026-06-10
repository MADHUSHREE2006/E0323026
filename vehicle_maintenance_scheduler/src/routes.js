const { Router } = require("express");
const { getSchedule } = require("./schedulerController");

const router = Router();

router.get("/schedule", getSchedule);

module.exports = router;
