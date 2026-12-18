const convertService = require('../services/convert');

/**
 * img2img / img2video generation endpoints.
 *
 * Hard safety rules enforced in services/convert.js (fail-closed):
 *  - prompt screened against the prohibited-category list before generation
 *  - source images must be owned by the requester and already moderated
 *  - every generated output is re-screened before it is returned/stored
 *  - outputs are watermarked as AI-generated
 */
exports.img2img = async (req, res, next) => {
  try {
    const { image, style, options } = req.body;
    const result = await convertService.img2img(image, style, options, req.user);
    res.json(result);
  } catch (error) {
    if (error.name === 'ModerationRefusedError') {
      return res.status(422).json({
        error: 'Request refused by content policy',
        reason: error.reason,
      });
    }
    next(error);
  }
};

exports.img2video = async (req, res, next) => {
  try {
    const { image, duration, options } = req.body;
    const result = await convertService.img2video(image, duration, options, req.user);
    res.json(result);
  } catch (error) {
    if (error.name === 'ModerationRefusedError') {
      return res.status(422).json({
        error: 'Request refused by content policy',
        reason: error.reason,
      });
    }
    next(error);
  }
};
