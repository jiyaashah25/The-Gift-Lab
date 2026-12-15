import app from './app.js';
import { env } from './config/env.js';
import { searchShopifyStorefrontProducts } from './services/products/shopifyStorefrontAdapter.js';

app.listen(env.port, () => {
  console.log(`[TheGiftLab Backend] Listening on port ${env.port} (${env.nodeEnv})`);
  if (env.nodeEnv !== 'test') {
    searchShopifyStorefrontProducts({}, { interests: [] }).catch((err) => {
      console.warn('[TheGiftLab Backend] Shopify cache warm-up skipped:', err?.message || err);
    });
  }
});

