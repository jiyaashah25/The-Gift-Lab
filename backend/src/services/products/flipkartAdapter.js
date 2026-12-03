import { env, isFlipkartConfigured } from '../../config/env.js';

export async function searchFlipkartProducts(keywords, preferences) {
  if (!isFlipkartConfigured()) {
    return {
      products: [],
      status: {
        provider: 'flipkart',
        configured: false,
        used: false,
        reason:
          'Flipkart Affiliate API credentials (FLIPKART_AFFILIATE_ID, FLIPKART_AFFILIATE_TOKEN) are not configured.',
      },
    };
  }

  const query = encodeURIComponent(keywords.slice(0, 3).join(' '));
  const url = `https://affiliate-api.flipkart.net/affiliate/1.0/search.json?query=${query}&resultCount=8`;

  try {
    const response = await fetch(url, {
      method: 'GET',
      headers: {
        'Fk-Affiliate-Id': env.flipkart.affiliateId,
        'Fk-Affiliate-Token': env.flipkart.affiliateToken,
        Accept: 'application/json',
      },
      signal: AbortSignal.timeout(8000),
    });

    if (!response.ok) {
      throw new Error(`Flipkart API responded with HTTP ${response.status}`);
    }

    const json = await response.json();
    const items = json?.products || [];
    const nowIso = new Date().toISOString().slice(0, 10);

    const products = items
      .map((entry) => entry?.productBaseInfoV1)
      .filter((info) => info?.productUrl && info?.title)
      .map((info) => {
        const priceAmount =
          info?.flipkartSpecialPrice?.amount ?? info?.flipkartSellingPrice?.amount ?? null;
        const imageUrls = info?.imageUrls || {};
        const imageUrl =
          imageUrls['400x400'] || imageUrls['200x200'] || '/assets/gifts/audio-tech.svg';

        return {
          id: `flipkart-${info.productId}`,
          title: info.title,
          description:
            info.productDescription || 'Verified Flipkart listing matching your search keywords.',
          category: info.categoryPath?.split('>')?.[0]?.trim() || 'General Gift',
          interests: preferences.interests,
          personalityTags: preferences.personality,
          occasionTags: [preferences.occasion],
          minAge: 0,
          maxAge: 120,
          price: typeof priceAmount === 'number' ? priceAmount : null,
          priceStatus: typeof priceAmount === 'number' ? 'verified' : 'unavailable',
          currency: info?.flipkartSellingPrice?.currency || 'INR',
          imageUrl,
          productUrl: info.productUrl,
          merchant: 'Flipkart',
          availability: info.inStock ? 'in_stock' : 'check_merchant',
          lastVerifiedAt: nowIso,
          source: 'flipkart-api',
        };
      });

    return {
      products,
      status: {
        provider: 'flipkart',
        configured: true,
        used: true,
        count: products.length,
        reason: null,
      },
    };
  } catch (err) {
    return {
      products: [],
      status: {
        provider: 'flipkart',
        configured: true,
        used: false,
        reason: `Flipkart API request failed: ${err.message}`,
      },
    };
  }
}

