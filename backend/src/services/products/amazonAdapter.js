import crypto from 'node:crypto';
import { env, isAmazonConfigured } from '../../config/env.js';

function signAwsV4({ host, path, payload, region, service, accessKey, secretKey, amzDate }) {
  const dateStamp = amzDate.slice(0, 8);
  const canonicalHeaders = `content-encoding:amz-1.0\ncontent-type:application/json; charset=utf-8\nhost:${host}\nx-amz-date:${amzDate}\nx-amz-target:com.amazon.paapi5.v1.ProductAdvertisingAPIv1.SearchItems\n`;
  const signedHeaders = 'content-encoding;content-type;host;x-amz-date;x-amz-target';
  const payloadHash = crypto.createHash('sha256').update(payload).digest('hex');

  const canonicalRequest = [
    'POST',
    path,
    '',
    canonicalHeaders,
    signedHeaders,
    payloadHash,
  ].join('\n');

  const algorithm = 'AWS4-HMAC-SHA256';
  const credentialScope = `${dateStamp}/${region}/${service}/aws4_request`;
  const stringToSign = [
    algorithm,
    amzDate,
    credentialScope,
    crypto.createHash('sha256').update(canonicalRequest).digest('hex'),
  ].join('\n');

  const kDate = crypto.createHmac('sha256', `AWS4${secretKey}`).update(dateStamp).digest();
  const kRegion = crypto.createHmac('sha256', kDate).update(region).digest();
  const kService = crypto.createHmac('sha256', kRegion).update(service).digest();
  const kSigning = crypto.createHmac('sha256', kService).update('aws4_request').digest();
  const signature = crypto.createHmac('sha256', kSigning).update(stringToSign).digest('hex');

  return `${algorithm} Credential=${accessKey}/${credentialScope}, SignedHeaders=${signedHeaders}, Signature=${signature}`;
}

async function fetchAmazonForInterest(interest, queryTerms, preferences) {
  const host =
    env.amazon.marketplace === 'www.amazon.in' ? 'webservices.amazon.in' : 'webservices.amazon.com';
  const path = '/paapi5/searchitems';
  const query = queryTerms.slice(0, 2).join(' ') || interest;

  const payload = JSON.stringify({
    Keywords: query,
    PartnerTag: env.amazon.partnerTag,
    PartnerType: 'Associates',
    Marketplace: env.amazon.marketplace,
    ItemCount: 6,
    MaxPrice: Math.round(preferences.maxBudget * 100),
    MinPrice: Math.round(preferences.minBudget * 100),
    Resources: [
      'Images.Primary.Large',
      'ItemInfo.Title',
      'ItemInfo.Features',
      'ItemInfo.Classifications',
      'Offers.Listings.Price',
      'Offers.Listings.Availability.Type',
    ],
  });

  const amzDate = new Date().toISOString().replace(/[:-]|\.\d{3}/g, '');
  const authorization = signAwsV4({
    host,
    path,
    payload,
    region: env.amazon.region,
    service: 'ProductAdvertisingAPI',
    accessKey: env.amazon.accessKey,
    secretKey: env.amazon.secretKey,
    amzDate,
  });

  const response = await fetch(`https://${host}${path}`, {
    method: 'POST',
    headers: {
      'content-encoding': 'amz-1.0',
      'content-type': 'application/json; charset=utf-8',
      host,
      'x-amz-date': amzDate,
      'x-amz-target': 'com.amazon.paapi5.v1.ProductAdvertisingAPIv1.SearchItems',
      Authorization: authorization,
    },
    body: payload,
    signal: AbortSignal.timeout(8000),
  });

  if (!response.ok) {
    throw new Error(`Amazon API responded with HTTP ${response.status}`);
  }

  const json = await response.json();
  const items = json?.SearchResult?.Items || [];
  const nowIso = new Date().toISOString().slice(0, 10);

  return items
    .filter((item) => item?.DetailPageURL && item?.ItemInfo?.Title?.DisplayValue)
    .map((item) => {
      const listing = item?.Offers?.Listings?.[0];
      const priceAmount = listing?.Price?.Amount ?? null;
      return {
        id: `amazon-${item.ASIN}`,
        title: item.ItemInfo.Title.DisplayValue,
        description:
          item?.ItemInfo?.Features?.DisplayValues?.slice(0, 2).join(' ') ||
          `Verified Amazon listing for ${interest}.`,
        category: item?.ItemInfo?.Classifications?.ProductGroup?.DisplayValue || interest,
        interests: [interest],
        personalityTags: preferences.personality,
        occasionTags: [preferences.occasion],
        minAge: 0,
        maxAge: 120,
        price: typeof priceAmount === 'number' ? priceAmount : null,
        priceStatus: typeof priceAmount === 'number' ? 'verified' : 'unavailable',
        currency: listing?.Price?.Currency || 'INR',
        imageUrl: item?.Images?.Primary?.Large?.URL || '/assets/gifts/placeholder.svg',
        imageType: item?.Images?.Primary?.Large?.URL ? 'marketplace' : 'placeholder',
        productUrl: item.DetailPageURL,
        merchant: 'Amazon',
        availability:
          !listing || /out\s*of\s*stock|unavailable/i.test(listing?.Availability?.Type || '')
            ? 'out_of_stock'
            : listing?.Availability?.Type === 'Now'
              ? 'in_stock'
              : 'check_merchant',
        lastVerifiedAt: nowIso,
        source: 'amazon-api',
      };
    });
}

export async function searchAmazonProducts(intelligence, preferences) {
  if (!isAmazonConfigured()) {
    return {
      products: [],
      status: {
        provider: 'amazon',
        configured: false,
        used: false,
        reason:
          'Amazon Creators / PA-API credentials (AMAZON_ACCESS_KEY, AMAZON_SECRET_KEY, AMAZON_PARTNER_TAG) are not configured.',
      },
    };
  }

  try {
    const interestsToQuery = preferences.interests;
    const allResults = [];

    for (const interest of interestsToQuery) {
      const terms = intelligence?.keywordsByInterest?.[interest] || [interest];
      const items = await fetchAmazonForInterest(interest, terms, preferences);
      allResults.push(...items);
    }

    return {
      products: allResults,
      status: {
        provider: 'amazon',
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
        provider: 'amazon',
        configured: true,
        used: false,
        reason: `Amazon API request failed: ${err.message}`,
      },
    };
  }
}
