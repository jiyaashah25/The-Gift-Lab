// DRAFT benchmark: expected picks per profile. Needs human review before use.
// Each list holds product ids from the curated catalogue that a sensible buyer would choose
// for that recipient, interest, budget and occasion. Profiles with no suitable products are
// marked as no expected picks, so they are excluded from scoring instead of counting against it.
export const BENCHMARK_PICKS = {
    'P01-sister-travel-birthday': ['curated-american-tourister-mist', 'curated-digitek-tripod-555', 'curated-omgs-jabalpur-travel-photobook'],
    'P02-father-gardening-fathers-day': ['curated-ugaoo-peace-lily', 'curated-ugaoo-aquarius-watering-can', 'shopify-ugaoo-6941093036164'],
    'P03-teen-gamer-birthday-tight': null, // no gaming product between 200 and 800 in the catalogue
    'P04-girlfriend-valentines-romantic': ['curated-giva-dual-tone-ring', 'curated-june-shop-couples-anniversary-photo-book', 'curated-giva-golden-tiered-earrings'],
    'P05-husband-anniversary-coffee': ['curated-instacuppa-french-press', 'curated-vahdam-tea-box', 'shopify-blue-tokai-9516855880'],
    'P06-boss-stationery-retirement': ['curated-parker-jotter', 'shopify-chumbak-15443285213362', 'shopify-crossword-8089514475737'],
    'P07-colleague-foodie-festival': ['curated-ferrero-rocher-16', 'curated-vahdam-tea-box', 'shopify-crossword-8236910084313'],
    'P08-kid-books-birthday': null, // no children's books in the catalogue
    'P09-kid-toys-under-budget': null, // only one toy within 100-600
    'P10-mother-jewellery-mothers-day': ['curated-giva-silver-pendant', 'curated-giva-golden-tiered-earrings', 'curated-giva-dual-tone-ring'],
    'P11-friend-anime-friendship-day': ['curated-demon-slayer-vol1', 'shopify-crossword-8166987497689', 'shopify-crossword-9371761541337'],
    'P12-partner-photography-anniversary': ['curated-june-shop-couples-anniversary-photo-book', 'curated-digitek-ring-light', 'curated-instax-film-20'],
    'P13-brother-fitness-graduation': ['curated-yonex-gr303', 'curated-noise-colorfit-icon2', 'curated-boldfit-yoga-mat'],
    'P14-grandmother-books-wedding-gift': ['shopify-crossword-8164504207577', 'shopify-crossword-8161296318681', 'curated-crossword-cryptic-crosswords'],
    'P15-friend-pets-housewarming': ['curated-huft-dog-toy', 'shopify-heads-up-for-tails-15565739982910', 'shopify-heads-up-for-tails-15566158168126'],
    'P16-uncle-watches-christmas': ['curated-casio-vintage-a158wa', 'curated-chumbak-jungle-watch', 'curated-boat-lunar-discovery-pro-2'],
    'P17-wife-beauty-valentines-romantic': ['curated-lakme-lipstick-kit', 'curated-minimalist-skincare-kit', 'curated-forest-essentials-mini', 'curated-nykaa-daily-essentials-combo'],
    'P18-tech-friend-technology-birthday': ['curated-logitech-g304', 'curated-noise-colorfit-icon2', 'curated-boat-airdopes-141'],
    'P19-roommate-coffee-small-budget': ['shopify-vahdam-10743433091', 'shopify-blue-tokai-9516855880'],
    'P20-mentor-books-teacher-day': ['curated-atomic-habits', 'shopify-crossword-8161296318681', 'shopify-crossword-8164504207577'],
    'P21-girlfriend-music-romantic-birthday': ['curated-boat-harry-potter-stone-190', 'curated-boat-airdopes-141', 'shopify-chumbak-9017893683378', 'shopify-noise-7741126475863'],
    'P22-multi-interest-sister': ['curated-digitek-tripod-555', 'curated-digitek-ring-light', 'curated-omgs-jabalpur-travel-photobook', 'curated-american-tourister-mist'],
    'P23-multi-interest-father': ['shopify-ugaoo-6941156704388', 'curated-instacuppa-french-press', 'curated-vahdam-tea-box', 'curated-atomic-habits'],
    'P24-gift-for-stranger-very-broad': null, // too vague to score
    'P25-luxury-high-budget-boss': ['curated-logitech-mx-master-3s', 'shopify-giva-9238949298338', 'curated-sony-wh-ch720n'],
    'P26-art-lover-colleague-small': ['curated-brustro-sketchbook', 'shopify-crossword-10471875674329'],
    'P27-cousin-sports-kids-boundary': ['curated-yonex-gr303', 'curated-boldfit-yoga-mat', 'shopify-boldfit-2115367075891'],
    'P28-home-decor-housewarming-mid': ['shopify-ugaoo-6941156704388', 'shopify-chumbak-8656294609074', 'curated-chumbak-jaipur-tea-set'],
    'P29-skincare-male-friend-birthday': ['curated-minimalist-skincare-kit', 'shopify-bombay-shaving-company-9024865697946', 'shopify-bombay-shaving-company-8966418694298'],
    'P30-impossible-budget-stress': null, // nothing fits a 0-50 budget
};