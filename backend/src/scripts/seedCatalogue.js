import { seedCuratedCatalogueToFirestore } from '../services/products/firestoreCatalogueService.js';
import { isFirebaseInitialized, getFirebaseInitError } from '../config/firebaseAdmin.js';

async function main() {
  if (!isFirebaseInitialized()) {
    console.error('[Seed] Cannot seed Firestore:', getFirebaseInitError());
    process.exit(1);
  }
  const count = await seedCuratedCatalogueToFirestore();
  console.log(`[Seed] Successfully seeded ${count} verified products into Firestore 'gifts' collection.`);
  process.exit(0);
}

main().catch((err) => {
  console.error('[Seed] Error:', err);
  process.exit(1);
});

