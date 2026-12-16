import app from './app.js';
import { env } from './config/env.js';
import { searchShopifyStorefrontProducts } from './services/products/shopifyStorefrontAdapter.js';
import { logger } from './utils/logger.js';

app.listen(env.port, () => {
  logger.info(`[TheGiftLab Backend] Listening on port ${env.port} (${env.nodeEnv})`);
  if (env.nodeEnv !== 'test') {
    searchShopifyStorefrontProducts({}, { interests: [] }).catch((err) => {
      logger.warn('[TheGiftLab Backend] Shopify cache warm-up skipped:', err?.message || err);
    });
  }
});