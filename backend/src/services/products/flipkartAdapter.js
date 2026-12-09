import { env, isFlipkartConfigured } from '../../config/env.js';

async function fetchFlipkartForInterest(interest, queryTerms, preferences) {
  const query = encodeURIComponent(queryTerms.slice(0, 2).join(' ') || interest);
  const url = `https://affiliate-api.flipkart.net/affiliate/1.0/search.json?query=${query}&resultCount=6`;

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

  return items
    .map((entry) => entry?.productBaseInfoV1)
    .filter((info) => info?.productUrl && info?.title)
    .map((info) => {
      const priceAmount =
        info?.flipkartSpecialPrice?.amount ?? info?.flipkartSellingPrice?.amount ?? null;
      const imageUrls = info?.imageUrls || {};
      const resolvedImage =
        imageUrls['800x800'] || imageUrls['400x400'] || imageUrls['200x200'] || '';
      const imageUrl = resolvedImage ? resolvedImage.replace(/^http:\/\//i, 'https://') : '/assets/gifts/placeholder.svg';

      return {
        id: `flipkart-${info.productId}`,
        marketplaceId: info.productId,
        sourceProductId: info.productId,
        brand: typeof info.productBrand === 'string' ? info.productBrand : null,
        title: info.title,
        description: typeof info.productDescription === 'string' ? info.productDescription : '',
        category: info.categoryPath?.split('>')?.filter(Boolean)?.at(-1)?.trim() || 'Product',
        interests: [],
        personalityTags: [],
        occasionTags: [],
        relationshipTags: [],
        giftingIntentTags: [],
        minAge: 0,
        maxAge: 120,
        price: typeof priceAmount === 'number' ? priceAmount : null,
        priceStatus: typeof priceAmount === 'number' ? 'verified' : 'unavailable',
        currency: info?.flipkartSellingPrice?.currency || 'INR',
        imageUrl,
        imageType: resolvedImage ? 'marketplace' : 'placeholder',
        productUrl: info.productUrl,
        merchant: 'Flipkart',
        availability:
          info.inStock === false
            ? 'out_of_stock'
            : info.inStock === true
              ? 'in_stock'
              : 'check_merchant',
        lastVerifiedAt: nowIso,
        source: 'flipkart-api',
      };
    });
}

export async function searchFlipkartProducts(intelligence, preferences) {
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

  try {
    const interestsToQuery = preferences.interests;
    const batches = await Promise.all(
      interestsToQuery.map((interest) => {
        const terms = intelligence?.keywordsByInterest?.[interest] || [interest];
        return fetchFlipkartForInterest(interest, terms, preferences);
      })
    );

    const allResults = batches.flat();
    return {
      products: allResults,
      status: {
        provider: 'flipkart',
        configured: true,
        used: true,
        count: allResults.length,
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
