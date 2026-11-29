import express from 'express';
import { generateVisionResponse } from "../services/llmProvider.js";

const router = express.Router();

router.post('/', async (req, res) => {
  const { prompt, imageUrl } = req.body;
  if (!prompt || !imageUrl) {
    return res.status(400).json({ error: 'Both prompt and imageUrl are required' });
  }

  try {
    const result = await generateVisionResponse({ prompt, imageUrl, feature: "vision" });
    return res.json({ response: result.content });
  } catch (error) {
    console.error('[Vision] LLM request failed:', {
      requestId: error?.requestId || null,
      provider: error?.provider || null,
      failureType: error?.failureType || null,
      code: error?.code || null
    });
    const unavailable = error?.retryable === false || error?.code?.startsWith('OPENROUTER_') || error?.code === 'LLM_VISION_UNAVAILABLE';
    return res.status(unavailable ? 503 : 500).json({
      error: 'Vision analysis is temporarily unavailable. Other learning services remain available.'
    });
  }
});

export default router;
