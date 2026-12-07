/**
 * POST /api/links/extract
 * Body: { url } — a TikTok video link, or a vm.tiktok.com / vt.tiktok.com / tiktok.com/t/ short link.
 * 200 { platform, url, status, locationTag, caption, pinText }
 * status "unavailable" (with a reason) means TikTok gave us nothing: offer manual search.
 * 400 when url is missing or isn't a TikTok link. TikTok is not called.
 */

const express = require("express");
const { body } = require("express-validator");
const validateRequest = require("../middleware/validateRequest");
const { extractTikTokPost, isTikTokUrl } = require("../logic/tiktokExtraction");

const router = express.Router();

router.post("/links/extract",
    body("url")
        .isString().withMessage("Paste a TikTok link.").bail()
        .trim().notEmpty().withMessage("Paste a TikTok link.").bail()
        .custom(isTikTokUrl).withMessage("That isn't a TikTok video link."),
    validateRequest,
    async (req, res) => {
        res.json(await extractTikTokPost(req.body.url));
    }
);

module.exports = router;