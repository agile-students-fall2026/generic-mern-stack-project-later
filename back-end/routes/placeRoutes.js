/**
 * GET   /api/places/:id   -> getPlaceDetail()
 * PATCH /api/places/:id   -> updatePlaceDetails()
 *       body { name, categoryId, neighborhood }
 */

const express = require("express");
const { body } = require("express-validator");
const validateRequest = require("../middleware/validateRequest");
const { getPlaceDetail, updatePlaceDetails, CATEGORY_IDS } = require("../logic/places");

const router = express.Router();

const validateEdit = [
  body("name")
    .isString().withMessage("Give the place a name.").bail()
    .trim()
    .notEmpty().withMessage("Give the place a name."),
  body("neighborhood")
    .isString().withMessage("The neighborhood has to be text.").bail()
    .trim(),
  body("categoryId").isIn(CATEGORY_IDS).withMessage("Pick a category from the list."),
  validateRequest,
];

router.get("/places/:id", async (req, res) => {
  const place = await getPlaceDetail(req.params.id, req.user.id);
  if (!place) return res.status(404).json({ error: "Place not found" });
  return res.json(place);
});

router.patch("/places/:id", validateEdit, async (req, res) => {
  const result = await updatePlaceDetails(req.params.id, req.body);
  if (!result.ok) return res.status(404).json({ error: "Place not found" });

  // Send the updated place back so the page doesn't need a second GET
  return res.json(await getPlaceDetail(req.params.id, req.user.id));
});

module.exports = router;
