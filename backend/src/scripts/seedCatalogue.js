import { seedCuratedCatalogueToFirestore } from '../services/products/firestoreCatalogueService.js';
import { isFirebaseInitialized, getFirebaseInitError } from '../config/firebaseAdmin.js';
import { CURATED_CATALOGUE } from '../services/products/curatedCatalogueData.js';
import {
  CATALOGUE_CATEGORY_TARGETS,
  CATALOGUE_TARGET_COUNT,
  validateCatalogueProducts,
} from '../services/products/catalogueValidator.js';

function buildCatalogueReport(validation) {
  const { summary } = validation;
  const categories = Object.fromEntries(
    Object.entries(CATALOGUE_CATEGORY_TARGETS).map(([category, target]) => [
      category,
      {
        records: summary.categoryCounts[category],
        verified: summary.verifiedCategoryCounts[category],
        target,
        remaining: Math.max(0, target - summary.verifiedCategoryCounts[category]),
      },
    ])
  );

  return {
    valid: validation.valid,
    totalRecords: summary.totalRecords,
    uniqueRecords: summary.uniqueRecords,
    target: CATALOGUE_TARGET_COUNT,
    targetShortfall: summary.targetShortfall,
    recordShortfall: summary.recordShortfall,
    targetMet: summary.targetMet,
    verifiedPriceCount: summary.verifiedPriceCount,
    validVerifiedProductCount: summary.validVerifiedProductCount,
    indicativePriceCount: summary.indicativePriceCount,
    categories,
    errors: validation.errors,
    warnings: validation.warnings,
  };
}

async function main() {
  const dryRun = process.argv.includes('--dry-run');
  const validation = validateCatalogueProducts(CURATED_CATALOGUE);
  const report = buildCatalogueReport(validation);

  console.log(`[Seed] ${dryRun ? 'Dry-run' : 'Pre-import'} catalogue validation report:`);
  console.log(JSON.stringify(report, null, 2));

  if (!validation.valid) {
    process.exitCode = 1;
    return;
  }

  if (dryRun) return;

  if (!isFirebaseInitialized()) {
    console.error('[Seed] Cannot seed Firestore:', getFirebaseInitError());
    process.exitCode = 1;
    return;
  }

  const count = await seedCuratedCatalogueToFirestore();
  console.log(`[Seed] Successfully upserted ${count} catalogue products into Firestore 'gifts' collection.`);
}

main().catch((err) => {
  console.error('[Seed] Error:', err);
  process.exit(1);
});

