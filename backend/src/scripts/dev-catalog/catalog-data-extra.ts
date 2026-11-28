// Development seed catalogue, part 2 (added 2026-11-22): 100 more placeholder products for the same
// 14 categories, keyed by category name. Same conventions as catalog-data.ts: generic names (no
// brands), prices in euro cents, no images or ratings, working Nepali translations to be checked.
import type { SeedProduct } from "./catalog-data.js";
import { ALCOHOL_NOTE, CAFFEINE_NOTE } from "./catalog-notes.js";

const item = (
  nameEn: string,
  nameNp: string,
  unit: string,
  price: number,
  stock: number,
  description: string,
  offerPrice?: number
): SeedProduct => ({
  nameEn,
  nameNp,
  unit,
  price,
  stock,
  description,
  ...(offerPrice !== undefined && { offerPrice }),
});

export const EXTRA_DEV_PRODUCTS: Record<string, SeedProduct[]> = {
  "Kitchen & Dining": [
    item(
      "Steel Mixing Bowls Set of 3",
      "स्टिलको मिक्सिङ बाउल सेट",
      "set of 3",
      1599,
      9,
      "Three nesting stainless steel mixing bowls."
    ),
    item(
      "Aluminium Kadhai 30 cm",
      "अल्मुनियमको कराही ३० सेमी",
      "1 piece",
      2299,
      6,
      "Deep 30 cm aluminium pan for curries and frying."
    ),
    item(
      "Cast Iron Tawa 28 cm",
      "फलामको तावा २८ सेमी",
      "1 piece",
      2499,
      5,
      "Flat cast iron griddle for roti and dosa."
    ),
    item(
      "Steel Ladle and Spatula Set",
      "स्टिलको डाडु पन्यू सेट",
      "set of 3",
      1199,
      10,
      "Stainless steel ladle, slotted spoon and spatula."
    ),
    item(
      "Insulated Lunch Box 3 Tier",
      "तीन तहको टिफिन बक्स",
      "1 piece",
      1999,
      8,
      "Three stacking stainless steel containers in an insulated carrier."
    ),
    item(
      "Glass Food Storage Jars 3 Pack",
      "सिसाको भाँडा ३ वटा",
      "3 pieces",
      1499,
      7,
      "Airtight glass jars for rice, lentils and spices."
    ),
    item(
      "Electric Rice Cooker 1.8 L",
      "बिजुलीको राइस कुकर १.८ लिटर",
      "1 piece",
      3999,
      4,
      "1.8 litre electric rice cooker with a keep-warm setting.",
      3499
    ),
  ],
  "Cooking Essentials": [
    item(
      "Fenugreek Seeds 200 g",
      "मेथीको दाना २०० ग्राम",
      "200 g",
      249,
      30,
      "Whole fenugreek seeds for tempering and pickles."
    ),
    item(
      "Black Mustard Seeds 200 g",
      "रायोको दाना २०० ग्राम",
      "200 g",
      229,
      30,
      "Whole black mustard seeds."
    ),
    item("Carom Seeds Ajwain 100 g", "ज्वानो १०० ग्राम", "100 g", 249, 25, "Whole carom seeds."),
    item(
      "Green Cardamom Pods 50 g",
      "सुकमेल ५० ग्राम",
      "50 g",
      599,
      15,
      "Whole green cardamom pods."
    ),
    item("Cinnamon Sticks 100 g", "दालचिनी १०० ग्राम", "100 g", 349, 20, "Whole cinnamon sticks."),
    item("Whole Cloves 50 g", "ल्वाङ ५० ग्राम", "50 g", 399, 18, "Whole dried cloves."),
    item(
      "Asafoetida Hing 50 g",
      "हिङ ५० ग्राम",
      "50 g",
      349,
      15,
      "Ground asafoetida for dal and vegetables."
    ),
    item(
      "Ginger Garlic Paste 300 g",
      "अदुवा लसुनको पेस्ट ३०० ग्राम",
      "300 g",
      299,
      20,
      "Ready-made ginger and garlic paste. Refrigerate after opening."
    ),
    item(
      "Olive Oil 750 ml",
      "जैतुनको तेल ७५० मिलि",
      "750 ml",
      899,
      18,
      "Extra virgin olive oil.",
      799
    ),
    item(
      "Momo Masala 100 g",
      "मःम मसला १०० ग्राम",
      "100 g",
      299,
      20,
      "Spice blend for momo filling and achar."
    ),
  ],
  "Green Vegetables": [
    item("Broccoli", "ब्रोकाउली", "1 piece", 199, 15, "One fresh broccoli head."),
    item("White Cabbage", "बन्दाकोबी", "1 piece", 179, 20, "One whole white cabbage."),
    item("Cauliflower", "काउली", "1 piece", 249, 15, "One whole cauliflower."),
    item("Bottle Gourd Lauka", "लौका", "1 piece", 299, 8, "One fresh bottle gourd."),
    item("Green Peas", "हरियो केराउ", "500 g", 299, 12, "Fresh green peas in the pod."),
    item("Courgettes", "जुकिनी", "500 g", 249, 15, "Fresh green courgettes."),
    item("Spring Onions", "हरियो प्याज", "1 bunch", 129, 20, "One bunch of spring onions."),
    item(
      "Fresh Fenugreek Leaves Methi",
      "मेथीको साग",
      "1 bunch",
      149,
      0,
      "One bunch of fresh fenugreek leaves."
    ),
  ],
  Fruits: [
    item("Green Pears", "हरियो नासपाती", "1 kg", 279, 20, "Fresh green pears."),
    item("Kiwi Fruit", "किवी", "500 g", 299, 15, "Fresh kiwi fruit."),
    item("Watermelon", "तरबुजा", "1 piece", 499, 6, "One whole watermelon."),
    item("Pineapple", "भुइँकटहर", "1 piece", 349, 10, "One whole pineapple."),
    item("Guava", "अम्बा", "500 g", 349, 0, "Fresh guavas."),
    item("Strawberries", "स्ट्रबेरी", "250 g", 299, 12, "Fresh strawberries.", 249),
    item("Lychees", "लिची", "500 g", 449, 8, "Fresh lychees."),
    item("Clementines", "क्लेमेन्टाइन सुन्तला", "1 kg", 279, 25, "Small, easy-peel clementines."),
  ],
  "Dried Pantry Goods": [
    item(
      "Yellow Moong Dal 1 kg",
      "मुगीको दाल १ किलो",
      "1 kg",
      329,
      25,
      "Split and hulled yellow mung lentils."
    ),
    item(
      "Kidney Beans Rajma 1 kg",
      "राजमा १ किलो",
      "1 kg",
      349,
      20,
      "Dried red kidney beans. Soak and boil well before eating."
    ),
    item("Black-Eyed Beans 1 kg", "बोडी १ किलो", "1 kg", 299, 15, "Dried black-eyed beans."),
    item(
      "Whole Wheat Atta Flour 5 kg",
      "गहुँको आटा ५ किलो",
      "5 kg",
      999,
      15,
      "Whole wheat flour for roti and puri."
    ),
    item(
      "Gram Flour Besan 1 kg",
      "बेसन १ किलो",
      "1 kg",
      299,
      20,
      "Chickpea flour for pakoras and sweets."
    ),
    item("Semolina Suji 1 kg", "सुजी १ किलो", "1 kg", 199, 20, "Fine wheat semolina."),
    item(
      "Sona Masuri Rice 5 kg",
      "सोना मसुरी चामल ५ किलो",
      "5 kg",
      1099,
      12,
      "Medium-grain everyday rice."
    ),
    item(
      "Puffed Rice Murai 400 g",
      "मुरै ४०० ग्राम",
      "400 g",
      199,
      15,
      "Light puffed rice for snacks and chatpate."
    ),
    item(
      "Dried Soya Chunks 500 g",
      "सोयाबिन चङ्क्स ५०० ग्राम",
      "500 g",
      249,
      18,
      "Dried soya protein chunks. Soak before cooking."
    ),
  ],
  "Soft Drinks": [
    item(
      "Still Mineral Water 6 x 1.5 L",
      "मिनरल पानी ६ x १.५ लिटर",
      "6 x 1.5 L",
      299,
      25,
      "Six bottles of still mineral water."
    ),
    item(
      "Lemon Iced Tea 1.5 L",
      "कागती आइस्ड चिया १.५ लिटर",
      "1.5 L",
      219,
      20,
      "Lemon-flavoured iced tea drink."
    ),
    item("Apple Juice 1 L", "स्याउको जुस १ लिटर", "1 L", 229, 18, "Apple juice from concentrate."),
    item("Tonic Water 1 L", "टनिक वाटर १ लिटर", "1 L", 179, 15, "Carbonated tonic water."),
    item(
      "Mango Lassi Drink 500 ml",
      "आँपको लस्सी ५०० मिलि",
      "500 ml",
      249,
      12,
      "Yoghurt and mango drink. Keep refrigerated."
    ),
    item(
      "Cola Can 6 x 330 ml",
      "कोला क्यान ६ x ३३० मिलि",
      "6 x 330 ml",
      449,
      20,
      "Six cans of cola.",
      399
    ),
  ],
  "Beer, Wine & Spirits": [
    item(
      "Wheat Beer 500 ml",
      "गहुँको बियर ५०० मिलि",
      "500 ml",
      249,
      18,
      `Unfiltered wheat beer. ${ALCOHOL_NOTE}`
    ),
    item(
      "Rosé Wine 750 ml",
      "रोजे वाइन ७५० मिलि",
      "750 ml",
      899,
      8,
      `Dry rosé wine. ${ALCOHOL_NOTE}`
    ),
    item(
      "Sparkling Wine 750 ml",
      "स्पार्कलिङ वाइन ७५० मिलि",
      "750 ml",
      1299,
      6,
      `Dry sparkling wine. ${ALCOHOL_NOTE}`
    ),
    item(
      "London Dry Gin 700 ml",
      "जिन ७०० मिलि",
      "700 ml",
      2199,
      5,
      `London dry gin. ${ALCOHOL_NOTE}`
    ),
    item("Vodka 700 ml", "भोड्का ७०० मिलि", "700 ml", 1899, 0, `Plain vodka. ${ALCOHOL_NOTE}`),
  ],
  "Energy Drinks": [
    item(
      "Berry Energy Drink Can 250 ml",
      "बेरी इनर्जी ड्रिंक २५० मिलि",
      "250 ml",
      139,
      24,
      `Berry-flavoured carbonated energy drink. ${CAFFEINE_NOTE}`
    ),
    item(
      "Energy Shot 60 ml",
      "इनर्जी सट ६० मिलि",
      "60 ml",
      179,
      20,
      `Small concentrated energy shot. ${CAFFEINE_NOTE}`
    ),
    item(
      "Sugar-Free Energy Drink 4 x 250 ml Pack",
      "सुगर फ्री इनर्जी ड्रिंक ४ x २५० मिलि",
      "4 x 250 ml",
      479,
      12,
      `Four cans of energy drink with sweeteners. ${CAFFEINE_NOTE}`
    ),
    item(
      "Citrus Energy Drink Can 500 ml",
      "सिट्रस इनर्जी ड्रिंक ५०० मिलि",
      "500 ml",
      199,
      18,
      `Citrus-flavoured carbonated energy drink. ${CAFFEINE_NOTE}`
    ),
  ],
  "Kitchen Cleaning": [
    item(
      "Lemon Dishwashing Liquid 500 ml",
      "कागती डिसवासिङ लिक्विड ५०० मिलि",
      "500 ml",
      179,
      25,
      "Lemon-scented washing-up liquid."
    ),
    item(
      "Oven and Grill Cleaner 500 ml",
      "ओभन र ग्रिल क्लिनर ५०० मिलि",
      "500 ml",
      399,
      10,
      "Foaming cleaner for ovens and grills. Wear gloves."
    ),
    item(
      "Rubber Cleaning Gloves",
      "रबरको पन्जा",
      "1 pair",
      199,
      20,
      "Reusable rubber gloves, medium size."
    ),
    item(
      "Dishwasher Rinse Aid 500 ml",
      "डिसवासर रिन्स एड ५०० मिलि",
      "500 ml",
      349,
      12,
      "Rinse aid for streak-free dishes."
    ),
    item(
      "Bin Bags 50 Pack",
      "फोहोर थैली ५० वटा",
      "50 pieces",
      299,
      25,
      "Strong 30 litre bin bags."
    ),
    item(
      "Kitchen Paper Towels 2 Rolls",
      "किचन पेपर टावेल २ रोल",
      "2 rolls",
      249,
      20,
      "Absorbent kitchen paper.",
      199
    ),
  ],
  "Bathroom & Toilet Cleaning": [
    item(
      "Thick Bleach 1 L",
      "ब्लिच १ लिटर",
      "1 L",
      149,
      25,
      "Thick bleach for toilets and drains. Keep away from children."
    ),
    item(
      "Toilet Tissue 9 Rolls",
      "ट्वाइलेट पेपर ९ रोल",
      "9 rolls",
      449,
      20,
      "Soft two-ply toilet tissue."
    ),
    item(
      "Glass and Mirror Cleaner 500 ml",
      "सिसा र ऐना सफा गर्ने स्प्रे ५०० मिलि",
      "500 ml",
      249,
      15,
      "Streak-free spray for glass and mirrors."
    ),
    item(
      "Drain Unblocker Gel 1 L",
      "नाली खोल्ने जेल १ लिटर",
      "1 L",
      499,
      10,
      "Gel for blocked sinks and drains. Wear gloves."
    ),
    item(
      "Bathroom Cleaning Wipes 40 Pack",
      "बाथरुम सफा गर्ने वाइप्स ४० वटा",
      "40 pieces",
      279,
      18,
      "Disposable wipes for bathroom surfaces."
    ),
    item(
      "Toilet Plunger",
      "ट्वाइलेट प्लन्जर",
      "1 piece",
      599,
      6,
      "Rubber plunger with a wooden handle."
    ),
  ],
  "Floor Cleaning": [
    item(
      "Pine Floor Cleaner 1.5 L",
      "पाइन फ्लोर क्लिनर १.५ लिटर",
      "1.5 L",
      329,
      15,
      "Pine-scented cleaner for tiled floors."
    ),
    item(
      "Tile and Grout Cleaner 750 ml",
      "टायल र ग्राउट क्लिनर ७५० मिलि",
      "750 ml",
      349,
      10,
      "Spray cleaner for tile joints."
    ),
    item(
      "Floor Squeegee with Handle",
      "फ्लोर स्क्वीजी",
      "1 piece",
      799,
      8,
      "Rubber floor squeegee with a long handle."
    ),
    item(
      "Cotton Floor Cloths 3 Pack",
      "कपडाको पोछा ३ वटा",
      "3 pieces",
      299,
      20,
      "Thick cotton cloths for mopping."
    ),
    item(
      "Wooden Floor Polish 750 ml",
      "काठको भुइँ पालिस ७५० मिलि",
      "750 ml",
      499,
      0,
      "Polish for sealed wooden floors."
    ),
  ],
  Snacks: [
    item(
      "Cheese Puffs 100 g",
      "चिज पफ १०० ग्राम",
      "100 g",
      179,
      25,
      "Baked corn puffs with cheese flavour."
    ),
    item("Banana Chips 200 g", "केराको चिप्स २०० ग्राम", "200 g", 249, 20, "Salted banana chips."),
    item("Masala Peanuts 200 g", "मसला बदाम २०० ग्राम", "200 g", 229, 20, "Spiced coated peanuts."),
    item("Cashew Nuts 250 g", "काजु २५० ग्राम", "250 g", 599, 15, "Whole cashew nuts."),
    item("Raisins 250 g", "किसमिस २५० ग्राम", "250 g", 299, 20, "Seedless raisins."),
    item(
      "Chocolate Cream Biscuits 300 g",
      "चकलेट क्रिम बिस्कुट ३०० ग्राम",
      "300 g",
      199,
      25,
      "Biscuits with a chocolate cream filling."
    ),
    item(
      "Cumin Biscuits 400 g",
      "जीरा बिस्कुट ४०० ग्राम",
      "400 g",
      249,
      15,
      "Savoury biscuits with cumin."
    ),
    item(
      "Spicy Instant Noodles 5 Pack",
      "पिरो चाउचाउ ५ प्याक",
      "5 x 70 g",
      269,
      30,
      "Spicy instant noodles with seasoning."
    ),
    item(
      "Popcorn Kernels 500 g",
      "पपकर्न मकै ५०० ग्राम",
      "500 g",
      199,
      15,
      "Dried corn kernels for popping."
    ),
    item(
      "Sesame Seed Bars 6 Pack",
      "तिलको बार ६ वटा",
      "6 pieces",
      299,
      12,
      "Crunchy sesame and jaggery bars.",
      249
    ),
  ],
  "Personal Care": [
    item(
      "Anti-Dandruff Shampoo 400 ml",
      "रुसा हटाउने स्याम्पु ४०० मिलि",
      "400 ml",
      549,
      15,
      "Shampoo for dandruff-prone hair."
    ),
    item("Shower Gel 500 ml", "सावर जेल ५०० मिलि", "500 ml", 349, 20, "Mild everyday shower gel."),
    item(
      "Aloe Vera Gel 200 ml",
      "एलोभेरा जेल २०० मिलि",
      "200 ml",
      399,
      15,
      "Soothing aloe vera gel for skin."
    ),
    item(
      "Sunscreen SPF 50 200 ml",
      "सनस्क्रिन एसपिएफ ५० २०० मिलि",
      "200 ml",
      899,
      10,
      "High-protection sun lotion.",
      799
    ),
    item(
      "Disposable Razors 4 Pack",
      "रेजर ४ वटा",
      "4 pieces",
      499,
      15,
      "Three-blade disposable razors."
    ),
    item(
      "Cotton Buds 200 Pack",
      "कटन बड २०० वटा",
      "200 pieces",
      149,
      25,
      "Paper-stem cotton buds."
    ),
    item("Mouthwash 500 ml", "माउथवास ५०० मिलि", "500 ml", 399, 15, "Alcohol-free mint mouthwash."),
    item("Wet Wipes 72 Pack", "वेट वाइप्स ७२ वटा", "72 pieces", 249, 20, "Gentle cleansing wipes."),
    item("Hand Cream 75 ml", "ह्यान्ड क्रिम ७५ मिलि", "75 ml", 299, 15, "Moisturising hand cream."),
    item(
      "Wide-Tooth Comb",
      "ठूलो दाँतीको काइँयो",
      "1 piece",
      199,
      0,
      "Wide-tooth comb for detangling."
    ),
  ],
  "Worship Essentials": [
    item(
      "Sandalwood Incense Cones 40 Pack",
      "चन्दनको धूप कोन ४० वटा",
      "40 pieces",
      399,
      15,
      "Sandalwood-scented incense cones."
    ),
    item(
      "Red Kumkum Powder 50 g",
      "रातो कुमकुम ५० ग्राम",
      "50 g",
      199,
      20,
      "Red kumkum powder for tika and puja."
    ),
    item(
      "Sacred Red Thread Roll",
      "रातो धागो मौली",
      "1 roll",
      149,
      25,
      "Red and yellow cotton thread for puja."
    ),
    item(
      "Brass Puja Bell",
      "पित्तलको पूजा घण्टी",
      "1 piece",
      899,
      6,
      "Small brass hand bell for worship."
    ),
    item(
      "Ghee Cotton Wicks 100 Pack",
      "घिउ बत्ती १०० वटा",
      "100 pieces",
      299,
      15,
      "Cotton wicks pre-soaked in ghee."
    ),
    item(
      "Artificial Marigold Garland",
      "कृत्रिम सयपत्रीको माला",
      "1 piece",
      349,
      8,
      "Reusable artificial marigold garland.",
      299
    ),
  ],
};
