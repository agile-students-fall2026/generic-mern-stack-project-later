const express = require("express");
const { query } = require("express-validator");
const validateRequest = require("../middleware/validateRequest");
const { getCityHeaders, getRankedPlaces } = require("../logic/cityListQueries");

const router = express.Router();

router.get("/lists", async (req, res) => {
  res.json(await getCityHeaders(req.user.id));
});

router.get("/cities/:cityId", async (req, res) => {
  const [header] = await getCityHeaders(req.user.id, req.params.cityId);
  if (!header) return res.status(404).json({ error: "City list not found" });
  res.json(header);
});

router.get("/cities/:cityId/places",
  query("category").optional().isString().withMessage("Category must be a string."),
  validateRequest,
  async (req, res) => {
    const places = await getRankedPlaces(req.user.id, req.params.cityId, req.query.category);
    if (!places) return res.status(404).json({ error: "City list not found" });
    res.json(places);
  }
);

module.exports = router;
