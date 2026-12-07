const express = require("express");
const { body, param } = require("express-validator");
const validateRequest = require("../middleware/validateRequest");
const { findUserList, getListMembers, getInviteOptions, sendListInvites } = require("../logic/listMembers");

const router = express.Router();

router.param("listId", async (req, res, next, listId) => {
  try {
    const list = await findUserList(req.user.id, { listId });
    if (!list) return res.status(404).json({ error: "List not found" });
    res.locals.list = list;
    next();
  } catch (error) {
    next(error);
  }
});

router.get("/lists/:listId/members", async (req, res) => {
  res.json(await getListMembers(res.locals.list));
});

router.get("/cities/:cityId/invite-options", async (req, res) => {
  const list = await findUserList(req.user.id, { cityId: req.params.cityId });
  const data = list && await getInviteOptions(list, req.user.id);
  if (!data) return res.status(404).json({ error: "City list not found" });
  res.json(data);
});

router.post("/lists/:listId/invites",
  body("toUserIds").isArray({ min: 1 }).withMessage("Choose at least one friend to invite."),
  body("toUserIds.*").isMongoId().withMessage("Choose at least one friend to invite."),
  validateRequest,
  async (req, res) => {
    const result = await sendListInvites(res.locals.list, req.user.id, req.body.toUserIds);
    if (!result.ok) return res.status(400).json({ error: result.error });
    res.json(result);
  }
);

module.exports = router;
