/**
 * Isolated in-memory Medusa/Mercur v2 Store API fixture responder.
 * Strictly for visual verification of the unmodified Mercur B2C Storefront
 * (commit fd2167a1a731ec1aadbbb39d68b760add6eda004) on http://localhost:3001.
 *
 * ZERO connections or writes to CoVie PostgreSQL, Redis, MinIO, or Spring Boot API.
 */
import http from 'node:http';
import crypto from 'node:crypto';
import { URL } from 'node:url';

const PORT = Number(process.env.MERCUR_PREVIEW_API_PORT || 9099);
const HOST = '127.0.0.1';

const NOW = '2026-10-15T10:00:00.000Z';

// ---------------------------------------------------------------------------
// 1. Regions
// ---------------------------------------------------------------------------
const REGIONS = [
  {
    id: 'reg_eu',
    name: 'Europe',
    currency_code: 'eur',
    automatic_taxes: true,
    countries: [
      { id: 'c_gb', iso_2: 'gb', iso_3: 'gbr', num_code: '826', name: 'UNITED KINGDOM', display_name: 'United Kingdom', region_id: 'reg_eu' },
      { id: 'c_de', iso_2: 'de', iso_3: 'deu', num_code: '276', name: 'GERMANY', display_name: 'Germany', region_id: 'reg_eu' },
      { id: 'c_pl', iso_2: 'pl', iso_3: 'pol', num_code: '616', name: 'POLAND', display_name: 'Poland', region_id: 'reg_eu' },
      { id: 'c_fr', iso_2: 'fr', iso_3: 'fra', num_code: '250', name: 'FRANCE', display_name: 'France', region_id: 'reg_eu' },
    ],
  },
  {
    id: 'reg_us',
    name: 'North America',
    currency_code: 'usd',
    automatic_taxes: false,
    countries: [
      { id: 'c_us', iso_2: 'us', iso_3: 'usa', num_code: '840', name: 'UNITED STATES', display_name: 'United States', region_id: 'reg_us' },
    ],
  },
];

// ---------------------------------------------------------------------------
// 2. 3-Level Category Hierarchy (Department -> Main Category -> Subcategory)
// ---------------------------------------------------------------------------
const RAW_CATEGORIES = [
  // Level 1: Parent departments (shown in Header ParentCategoryLinks)
  { id: 'pcat_women', handle: 'women', name: 'Women', rank: 0, parent_category_id: null, description: 'Curated womenswear, footwear, and designer accessories.' },
  { id: 'pcat_men', handle: 'men', name: 'Men', rank: 1, parent_category_id: null, description: 'Pre-loved menswear, sneakers, and archival outerwear.' },
  { id: 'pcat_kids', handle: 'kids', name: 'Kids', rank: 2, parent_category_id: null, description: 'Everyday essentials and youth streetwear.' },

  // Level 2: Main categories under Women (shown in CategoryNavbar when Women active)
  { id: 'pcat_w_footwear', handle: 'footwear', name: 'Footwear', rank: 0, parent_category_id: 'pcat_women', description: 'Designer sneakers, leather boots, and sandals.' },
  { id: 'pcat_w_clothing', handle: 'clothing', name: 'Clothing', rank: 1, parent_category_id: 'pcat_women', description: 'Tailoring, shirts, knitwear, and outerwear.' },
  { id: 'pcat_w_accessories', handle: 'accessories', name: 'Accessories', rank: 2, parent_category_id: 'pcat_women', description: 'Bags, sunglasses, scarves, and fine leather goods.' },
  { id: 'pcat_w_sport', handle: 'sport', name: 'Sport', rank: 3, parent_category_id: 'pcat_women', description: 'Performance sneakers and activewear.' },

  // Level 2: Main categories under Men
  { id: 'pcat_m_shoes', handle: 'mens-footwear', name: 'Men Footwear', rank: 0, parent_category_id: 'pcat_men', description: 'Archival runners, court sneakers, and Chelsea boots.' },
  { id: 'pcat_m_apparel', handle: 'mens-apparel', name: 'Apparel', rank: 1, parent_category_id: 'pcat_men', description: 'Heavyweight tees, shirts, and technical jackets.' },

  // Level 2: Main categories under Kids
  { id: 'pcat_k_essentials', handle: 'kids-essentials', name: 'Essentials', rank: 0, parent_category_id: 'pcat_kids', description: 'Durable everyday youth footwear and tops.' },

  // Level 3: Subcategories under Footwear (shown in Mega Menu CategoryDropdownMenu + HomeCategories)
  { id: 'pcat_sneakers', handle: 'sneakers', name: 'Sneakers', rank: 0, parent_category_id: 'pcat_w_footwear', description: 'Low-top, high-top, and archival designer sneakers.' },
  { id: 'pcat_boots', handle: 'boots', name: 'Boots', rank: 1, parent_category_id: 'pcat_w_footwear', description: 'Chunky leather boots and seasonal silhouettes.' },
  { id: 'pcat_sandals', handle: 'sandals', name: 'Sandals', rank: 2, parent_category_id: 'pcat_w_footwear', description: 'Minimalist leather slides and summer sandals.' },

  // Level 3: Subcategories under Clothing
  { id: 'pcat_shirts', handle: 'shirts', name: 'Shirts & Tops', rank: 0, parent_category_id: 'pcat_w_clothing', description: 'Crisp poplin shirts and relaxed studio silhouettes.' },
  { id: 'pcat_outerwear', handle: 'outerwear', name: 'Outerwear', rank: 1, parent_category_id: 'pcat_w_clothing', description: 'Wool coats, cropped trenches, and denim layers.' },

  // Level 3: Subcategories under Accessories
  { id: 'pcat_bags', handle: 'bags', name: 'Bags', rank: 0, parent_category_id: 'pcat_w_accessories', description: 'Structured shoulder bags and crossbodies.' },
  { id: 'pcat_eyewear', handle: 'eyewear', name: 'Eyewear', rank: 1, parent_category_id: 'pcat_w_accessories', description: 'Acetate frames and archival sunglasses.' },

  // Level 3: Subcategories under Men Footwear
  { id: 'pcat_m_runners', handle: 'runners', name: 'Runners', rank: 0, parent_category_id: 'pcat_m_shoes', description: 'Retro technical runners and cushioned trainers.' },
  { id: 'pcat_m_loafers', handle: 'loafers', name: 'Loafers & Boots', rank: 1, parent_category_id: 'pcat_m_shoes', description: 'Polished leather loafers and lug-sole boots.' },
];

function buildCategoryTree() {
  const byId = new Map(RAW_CATEGORIES.map((c) => [c.id, { ...c, metadata: {}, category_children: [] }]));
  for (const cat of byId.values()) {
    if (cat.parent_category_id && byId.has(cat.parent_category_id)) {
      byId.get(cat.parent_category_id).category_children.push(cat);
    }
  }
  const cloneNode = (node, depth = 0) => ({
    id: node.id,
    handle: node.handle,
    name: node.name,
    rank: node.rank,
    description: node.description,
    metadata: node.metadata,
    parent_category_id: node.parent_category_id,
    category_children: depth < 3 ? node.category_children.map((child) => cloneNode(child, depth + 1)) : [],
  });
  return Array.from(byId.values()).map((c) => cloneNode(c, 0));
}

const CATEGORIES = buildCategoryTree();

// ---------------------------------------------------------------------------
// 3. Collections (matches ShopByStyleSection links)
// ---------------------------------------------------------------------------
const COLLECTIONS = [
  { id: 'pcol_luxury', handle: 'luxury', title: 'Luxury', created_at: NOW },
  { id: 'pcol_vintage', handle: 'vintage', title: 'Vintage', created_at: NOW },
  { id: 'pcol_casual', handle: 'casual', title: 'Casual', created_at: NOW },
  { id: 'pcol_streetwear', handle: 'streetwear', title: 'Streetwear', created_at: NOW },
  { id: 'pcol_y2k', handle: 'y2k', title: 'Y2K', created_at: NOW },
];

// ---------------------------------------------------------------------------
// 4. Filterable Product Attributes (Facets)
// ---------------------------------------------------------------------------
const PRODUCT_ATTRIBUTES = [
  {
    id: 'attr_size',
    handle: 'size',
    name: 'Size',
    is_filterable: true,
    is_variant_axis: true,
    values: [
      { name: 'EU 38', rank: 1 },
      { name: 'EU 40', rank: 2 },
      { name: 'EU 42', rank: 3 },
      { name: 'EU 44', rank: 4 },
      { name: 'S', rank: 5 },
      { name: 'M', rank: 6 },
      { name: 'L', rank: 7 },
    ],
  },
  {
    id: 'attr_color',
    handle: 'color',
    name: 'Color',
    is_filterable: true,
    is_variant_axis: true,
    values: [
      { name: 'Black', rank: 1 },
      { name: 'White', rank: 2 },
      { name: 'Sand', rank: 3 },
      { name: 'Olive', rank: 4 },
      { name: 'Burgundy', rank: 5 },
    ],
  },
  {
    id: 'attr_condition',
    handle: 'condition',
    name: 'Condition',
    is_filterable: true,
    is_variant_axis: false,
    values: [
      { name: 'New with tags', rank: 1 },
      { name: 'Like new', rank: 2 },
      { name: 'Pre-loved', rank: 3 },
    ],
  },
];

// ---------------------------------------------------------------------------
// 5. Sellers
// ---------------------------------------------------------------------------
const SELLERS = [
  {
    id: 'sel_studio_fleek',
    handle: 'studio-fleek',
    name: 'Studio Fleek',
    description: 'Curated contemporary footwear and minimalist wardrobe staples authenticated in-house.',
    logo: '/images/product/seller-avatar.jpg',
    photo: '/images/product/seller-avatar.jpg',
    banner: '/images/banner-section/Image.jpg',
    is_premium: true,
    store_status: 'ACTIVE',
    metadata: { city: 'Warsaw', country: 'Poland' },
    created_at: '2024-03-10T09:00:00.000Z',
  },
  {
    id: 'sel_urban_archive',
    handle: 'urban-archive',
    name: 'Urban Archive',
    description: 'Rare archival sneakers, limited streetwear drops, and collector outerwear.',
    logo: '/images/product/seller-avatar.jpg',
    photo: '/images/product/seller-avatar.jpg',
    banner: '/images/hero/Image.jpg',
    is_premium: true,
    store_status: 'ACTIVE',
    metadata: { city: 'Berlin', country: 'Germany' },
    created_at: '2023-11-22T14:30:00.000Z',
  },
  {
    id: 'sel_nordic_vintage',
    handle: 'nordic-vintage',
    name: 'Nordic Vintage Co.',
    description: 'Pre-loved Scandinavian minimalism, crisp shirting, and seasonal leather goods.',
    logo: '/images/product/seller-avatar.jpg',
    photo: '/images/product/seller-avatar.jpg',
    banner: '/images/shop-by-styles/Image.jpg',
    is_premium: false,
    store_status: 'ACTIVE',
    metadata: { city: 'Copenhagen', country: 'Denmark' },
    created_at: '2024-07-04T11:15:00.000Z',
  },
];

// ---------------------------------------------------------------------------
// 6. Products & Multi-Seller Buybox Offers
// ---------------------------------------------------------------------------
function makePrice(amount, originalAmount, currencyCode = 'eur') {
  const withoutTax = Math.round(amount / 1.23);
  return {
    id: `pset_${amount}_${currencyCode}`,
    currency_code: currencyCode,
    calculated_amount: amount,
    calculated_amount_with_tax: amount,
    calculated_amount_without_tax: withoutTax,
    original_amount: originalAmount ?? amount,
    original_amount_with_tax: originalAmount ?? amount,
    original_amount_without_tax: Math.round((originalAmount ?? amount) / 1.23),
    calculated_price: {
      price_list_type: originalAmount && originalAmount > amount ? 'sale' : 'default',
    },
  };
}

const PRODUCT_DEFS = [
  {
    id: 'prod_runner_01',
    handle: 'nike-air-force-luxe-sneakers',
    title: 'Air Force 1 Luxe Leather Sneakers',
    subtitle: 'Authenticated archival pair with pebbled calfskin upper',
    description: 'Hand-inspected pre-loved Air Force 1 Luxe finished with tonal stitched midsole, soft leather lining, and rugged lugged outsole for daily urban wear.',
    thumbnail: '/images/categories/sneakers.png',
    images: [
      { id: 'img_1a', url: '/images/categories/sneakers.png' },
      { id: 'img_1b', url: '/images/product/review-image-1.jpg' },
      { id: 'img_1c', url: '/images/blog/post-1.jpg' },
    ],
    categoryIds: ['pcat_women', 'pcat_w_footwear', 'pcat_sneakers', 'pcat_men', 'pcat_m_shoes', 'pcat_m_runners'],
    collectionId: 'pcol_streetwear',
    color: 'Black',
    condition: 'Like new',
    sizes: ['EU 40', 'EU 42', 'EU 44'],
    basePrice: 185,
    originalPrice: 240,
    tags: [{ id: 'tag_1', value: 'Sneakers' }, { id: 'tag_2', value: 'Authenticated' }],
    primarySellerId: 'sel_studio_fleek',
  },
  {
    id: 'prod_boots_02',
    handle: 'chunky-leather-chelsea-boots',
    title: 'Chunky Leather Chelsea Boots',
    subtitle: 'Full-grain Italian calfskin with Vibram lug sole',
    description: 'Architectural ankle boots crafted from matte black calfskin with elastic side gussets, woven heel pull tabs, and storm-welted chunky outsole.',
    thumbnail: '/images/categories/boots.png',
    images: [
      { id: 'img_2a', url: '/images/categories/boots.png' },
      { id: 'img_2b', url: '/images/product/review-image-2.jpg' },
      { id: 'img_2c', url: '/images/blog/post-2.jpg' },
    ],
    categoryIds: ['pcat_women', 'pcat_w_footwear', 'pcat_boots', 'pcat_men', 'pcat_m_shoes', 'pcat_m_loafers'],
    collectionId: 'pcol_luxury',
    color: 'Black',
    condition: 'New with tags',
    sizes: ['EU 38', 'EU 40', 'EU 42'],
    basePrice: 320,
    originalPrice: 410,
    tags: [{ id: 'tag_3', value: 'Leather' }, { id: 'tag_4', value: 'Winter Edit' }],
    primarySellerId: 'sel_urban_archive',
  },
  {
    id: 'prod_shirt_03',
    handle: 'minimalist-poplin-overshirt',
    title: 'Minimalist Poplin Studio Overshirt',
    subtitle: 'Crisp organic cotton weave with dropped shoulder',
    description: 'Relaxed silhouette overshirt tailored from high-density Japanese cotton poplin. Features concealed horn buttons, squared chest pocket, and clean straight hem.',
    thumbnail: '/images/categories/shirt.png',
    images: [
      { id: 'img_3a', url: '/images/categories/shirt.png' },
      { id: 'img_3b', url: '/images/blog/post-3.jpg' },
      { id: 'img_3c', url: '/images/shop-by-styles/Image.jpg' },
    ],
    categoryIds: ['pcat_women', 'pcat_w_clothing', 'pcat_shirts', 'pcat_men', 'pcat_m_apparel'],
    collectionId: 'pcol_casual',
    color: 'White',
    condition: 'Like new',
    sizes: ['S', 'M', 'L'],
    basePrice: 129,
    originalPrice: 165,
    tags: [{ id: 'tag_5', value: 'Organic Cotton' }, { id: 'tag_6', value: 'Minimal' }],
    primarySellerId: 'sel_nordic_vintage',
  },
  {
    id: 'prod_sandals_04',
    handle: 'sculpted-leather-summer-sandals',
    title: 'Sculpted Leather Summer Sandals',
    subtitle: 'Contoured footbed with wide Nappa leather straps',
    description: 'Refined warm-weather sandals designed with supple cross straps and molded suede-lined footbed. Effortless pairing for linen tailoring and relaxed denim.',
    thumbnail: '/images/categories/sandals.png',
    images: [
      { id: 'img_4a', url: '/images/categories/sandals.png' },
      { id: 'img_4b', url: '/images/product/review-image-3.jpg' },
    ],
    categoryIds: ['pcat_women', 'pcat_w_footwear', 'pcat_sandals'],
    collectionId: 'pcol_vintage',
    color: 'Sand',
    condition: 'Pre-loved',
    sizes: ['EU 38', 'EU 40'],
    basePrice: 145,
    originalPrice: 195,
    tags: [{ id: 'tag_7', value: 'Summer' }, { id: 'tag_8', value: 'Leather' }],
    primarySellerId: 'sel_studio_fleek',
  },
  {
    id: 'prod_sport_05',
    handle: 'retro-mesh-performance-trainers',
    title: 'Retro Mesh Performance Trainers',
    subtitle: 'Breathable silver-mesh upper with dual-density cushioning',
    description: 'Y2K-inspired technical trainers blending open-cell mesh panels, metallic overlays, and responsive EVA midsole support.',
    thumbnail: '/images/categories/sport.png',
    images: [
      { id: 'img_5a', url: '/images/categories/sport.png' },
      { id: 'img_5b', url: '/images/categories/sneakers.png' },
    ],
    categoryIds: ['pcat_women', 'pcat_w_sport', 'pcat_sneakers', 'pcat_men', 'pcat_m_shoes', 'pcat_m_runners', 'pcat_kids', 'pcat_k_essentials'],
    collectionId: 'pcol_y2k',
    color: 'White',
    condition: 'New with tags',
    sizes: ['EU 40', 'EU 42', 'EU 44'],
    basePrice: 168,
    originalPrice: 210,
    tags: [{ id: 'tag_9', value: 'Sport' }, { id: 'tag_10', value: 'Y2K' }],
    primarySellerId: 'sel_urban_archive',
  },
  {
    id: 'prod_accessories_06',
    handle: 'structured-calfskin-shoulder-bag',
    title: 'Structured Calfskin Shoulder Bag',
    subtitle: 'Brushed silver hardware and suede interior lining',
    description: 'Compact architectural shoulder bag crafted in smooth vegetable-tanned leather with adjustable strap and magnetic flap closure.',
    thumbnail: '/images/categories/accessories.png',
    images: [
      { id: 'img_6a', url: '/images/categories/accessories.png' },
      { id: 'img_6b', url: '/images/banner-section/Image.jpg' },
    ],
    categoryIds: ['pcat_women', 'pcat_w_accessories', 'pcat_bags'],
    collectionId: 'pcol_luxury',
    color: 'Black',
    condition: 'Like new',
    sizes: ['M'],
    basePrice: 275,
    originalPrice: 360,
    tags: [{ id: 'tag_11', value: 'Accessories' }, { id: 'tag_12', value: 'Luxury' }],
    primarySellerId: 'sel_studio_fleek',
  },
  {
    id: 'prod_outerwear_07',
    handle: 'archival-denim-work-jacket',
    title: 'Archival Raw Denim Work Jacket',
    subtitle: '14oz selvedge indigo twill with triple-stitched seams',
    description: 'Boxy heritage chore jacket cut from unwashed selvedge denim. Develops distinctive patina with wear and features oversized utility pockets.',
    thumbnail: '/images/blog/post-1.jpg',
    images: [
      { id: 'img_7a', url: '/images/blog/post-1.jpg' },
      { id: 'img_7b', url: '/images/blog/post-2.jpg' },
    ],
    categoryIds: ['pcat_women', 'pcat_w_clothing', 'pcat_outerwear', 'pcat_men', 'pcat_m_apparel'],
    collectionId: 'pcol_vintage',
    color: 'Olive',
    condition: 'Pre-loved',
    sizes: ['S', 'M', 'L'],
    basePrice: 215,
    originalPrice: 280,
    tags: [{ id: 'tag_13', value: 'Denim' }, { id: 'tag_14', value: 'Vintage' }],
    primarySellerId: 'sel_nordic_vintage',
  },
  {
    id: 'prod_eyewear_08',
    handle: 'editorial-acetate-sunglasses',
    title: 'Editorial Acetate Sunglasses',
    subtitle: 'Hand-polished Italian Mazzucchelli frame with UV400 lenses',
    description: 'Bold geometric sunglasses crafted from thick bio-acetate with five-barrel stainless hinges and subtle tinted lenses.',
    thumbnail: '/images/blog/post-3.jpg',
    images: [
      { id: 'img_8a', url: '/images/blog/post-3.jpg' },
      { id: 'img_8b', url: '/images/categories/accessories.png' },
    ],
    categoryIds: ['pcat_women', 'pcat_w_accessories', 'pcat_eyewear', 'pcat_kids', 'pcat_k_essentials'],
    collectionId: 'pcol_y2k',
    color: 'Burgundy',
    condition: 'New with tags',
    sizes: ['M'],
    basePrice: 135,
    originalPrice: 175,
    tags: [{ id: 'tag_15', value: 'Eyewear' }, { id: 'tag_16', value: 'Editorial' }],
    primarySellerId: 'sel_urban_archive',
  },
];

const PRODUCTS = [];
const OFFERS = [];

for (const def of PRODUCT_DEFS) {
  const sizeOptId = `opt_size_${def.id}`;
  const colorOptId = `opt_color_${def.id}`;
  const sellerObj = SELLERS.find((s) => s.id === def.primarySellerId) || SELLERS[0];

  const variants = def.sizes.map((size, idx) => {
    const varId = `var_${def.id}_${idx + 1}`;
    const price = def.basePrice + idx * 5;
    const orig = def.originalPrice + idx * 5;
    return {
      id: varId,
      title: `${size} / ${def.color}`,
      sku: `${def.handle.slice(0, 8).toUpperCase()}-${idx + 1}`,
      inventory_quantity: 12 - idx * 2,
      manage_inventory: true,
      allow_backorder: false,
      calculated_price: makePrice(price, orig, 'eur'),
      options: [
        { id: `oval_s_${varId}`, option_id: sizeOptId, value: size, option: { id: sizeOptId, title: 'Size' } },
        { id: `oval_c_${varId}`, option_id: colorOptId, value: def.color, option: { id: colorOptId, title: 'Color' } },
      ],
    };
  });

  const productObj = {
    id: def.id,
    handle: def.handle,
    title: def.title,
    subtitle: def.subtitle,
    description: def.description,
    thumbnail: def.thumbnail,
    images: def.images,
    collection_id: def.collectionId,
    categories: def.categoryIds.map((cid) => ({ id: cid })),
    tags: def.tags,
    options: [
      {
        id: sizeOptId,
        title: 'Size',
        values: def.sizes.map((s, i) => ({ id: `ov_${def.id}_s_${i}`, value: s })),
      },
      {
        id: colorOptId,
        title: 'Color',
        values: [{ id: `ov_${def.id}_c_0`, value: def.color }],
      },
    ],
    variants,
    attribute_values: [
      { id: `av_${def.id}_cond`, value: def.condition, attribute: { id: 'attr_condition', handle: 'condition', name: 'Condition' } },
      { id: `av_${def.id}_col`, value: def.color, attribute: { id: 'attr_color', handle: 'color', name: 'Color' } },
      ...def.sizes.map((s, i) => ({
        id: `av_${def.id}_sz_${i}`,
        value: s,
        attribute: { id: 'attr_size', handle: 'size', name: 'Size' },
      })),
    ],
    seller: sellerObj,
    created_at: NOW,
    updated_at: NOW,
  };

  PRODUCTS.push(productObj);

  // Create multi-seller offers for every variant (Buybox + Compare Offers modal)
  for (const variant of variants) {
    const baseAmt = variant.calculated_price.calculated_amount;
    const origAmt = variant.calculated_price.original_amount;
    SELLERS.forEach((seller, sIdx) => {
      const offerAmt = baseAmt + sIdx * 12;
      OFFERS.push({
        id: `off_${variant.id}_${seller.id}`,
        product_id: def.id,
        variant_id: variant.id,
        seller_id: seller.id,
        seller,
        product: {
          id: def.id,
          title: def.title,
          handle: def.handle,
          thumbnail: def.thumbnail,
        },
        variant,
        inventory_quantity: Math.max(2, 10 - sIdx * 3),
        calculated_price: makePrice(offerAmt, origAmt + sIdx * 10, 'eur'),
        created_at: new Date(Date.parse(NOW) + sIdx * 3600000).toISOString(),
      });
    });
  }
}

// Attach sibling products to seller for "Similar items" carousel on PDP
for (const p of PRODUCTS) {
  p.seller = {
    ...p.seller,
    products: PRODUCTS.filter((other) => other.id !== p.id).slice(0, 4).map((o) => ({
      id: o.id,
      handle: o.handle,
      title: o.title,
      thumbnail: o.thumbnail,
      variants: o.variants,
    })),
  };
}

// ---------------------------------------------------------------------------
// 7. In-Memory Cart, Shipping, Payment & Demo Session State
// ---------------------------------------------------------------------------
const CARTS = new Map();
const ORDERS = new Map();
const ORDER_GROUPS = new Map();

function getRegionById(regionId) {
  return REGIONS.find((r) => r.id === regionId) || REGIONS[0];
}

function recalcCart(cart) {
  const itemSubtotal = cart.items.reduce((sum, item) => sum + item.unit_price * item.quantity, 0);
  const shippingSubtotal = (cart.shipping_methods || []).reduce((sum, sm) => sum + (sm.amount || 0), 0);
  const discountSubtotal = (cart.promotions || []).length > 0 ? Math.round(itemSubtotal * 0.1) : 0;
  const taxTotal = Math.round((itemSubtotal - discountSubtotal) * 0.19);
  cart.item_subtotal = itemSubtotal;
  cart.subtotal = itemSubtotal;
  cart.shipping_subtotal = shippingSubtotal;
  cart.shipping_total = shippingSubtotal;
  cart.discount_subtotal = discountSubtotal;
  cart.discount_total = discountSubtotal;
  cart.tax_total = taxTotal;
  cart.total = Math.max(0, itemSubtotal - discountSubtotal + shippingSubtotal);
  return cart;
}

function createCart(regionId = 'reg_eu') {
  const region = getRegionById(regionId);
  const id = `cart_${crypto.randomBytes(6).toString('hex')}`;
  const cart = {
    id,
    region_id: region.id,
    region,
    currency_code: region.currency_code,
    email: null,
    items: [],
    shipping_methods: [],
    promotions: [],
    shipping_address: null,
    billing_address: null,
    payment_collection: null,
    item_subtotal: 0,
    subtotal: 0,
    shipping_subtotal: 0,
    shipping_total: 0,
    discount_subtotal: 0,
    discount_total: 0,
    tax_total: 0,
    total: 0,
    created_at: new Date().toISOString(),
  };
  CARTS.set(id, cart);
  return cart;
}

const DEMO_CUSTOMER = {
  id: 'cus_preview_demo',
  email: 'preview@mercur.local',
  first_name: 'Alex',
  last_name: 'Morgan',
  phone: '+48 500 100 200',
  addresses: [
    {
      id: 'addr_preview_1',
      address_name: 'Home',
      first_name: 'Alex',
      last_name: 'Morgan',
      address_1: 'Mokotowska 49',
      address_2: '',
      city: 'Warsaw',
      postal_code: '00-542',
      province: 'Mazowieckie',
      country_code: 'pl',
      phone: '+48 500 100 200',
      is_default_shipping: true,
      is_default_billing: true,
    },
  ],
  orders: [],
};

// ---------------------------------------------------------------------------
// 8. Query Helpers & Router
// ---------------------------------------------------------------------------
function parseQuery(searchParams) {
  const result = {};
  for (const [rawKey, value] of searchParams.entries()) {
    // Handle qs bracket arrays like handle[0]=... or category_id[0]=... or attributes[size][0]=...
    const match2 = rawKey.match(/^([^[]+)\[([^\]]+)\]\[([^\]]+)\]$/);
    if (match2) {
      const [, k1, k2] = match2;
      result[k1] = result[k1] || {};
      result[k1][k2] = result[k1][k2] || [];
      result[k1][k2].push(value);
      continue;
    }
    const match1 = rawKey.match(/^([^[]+)\[([^\]]*)\]$/);
    if (match1) {
      const [, k1, k2] = match1;
      if (k2 === '' || /^\d+$/.test(k2)) {
        result[k1] = result[k1] || [];
        result[k1].push(value);
      } else {
        result[k1] = result[k1] || {};
        result[k1][k2] = value;
      }
      continue;
    }
    if (result[rawKey] !== undefined) {
      result[rawKey] = Array.isArray(result[rawKey]) ? [...result[rawKey], value] : [result[rawKey], value];
    } else {
      result[rawKey] = value;
    }
  }
  return result;
}

function asArray(v) {
  if (!v) return [];
  return Array.isArray(v) ? v : [v];
}

function readBody(req) {
  return new Promise((resolve) => {
    const chunks = [];
    req.on('data', (c) => chunks.push(c));
    req.on('end', () => {
      const text = Buffer.concat(chunks).toString('utf8');
      if (!text) return resolve({});
      try {
        resolve(JSON.parse(text));
      } catch {
        resolve({});
      }
    });
  });
}

function sendJson(res, status, data) {
  res.writeHead(status, {
    'Content-Type': 'application/json',
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization, x-publishable-api-key',
    'Access-Control-Allow-Methods': 'GET, POST, PATCH, PUT, DELETE, OPTIONS',
  });
  res.end(JSON.stringify(data));
}

function mapProductForRegion(product, regionId) {
  const region = getRegionById(regionId);
  if (region.currency_code === 'eur') return product;
  // Convert EUR -> USD (x1.08) for US region switcher preview
  return {
    ...product,
    variants: product.variants.map((v) => ({
      ...v,
      calculated_price: makePrice(
        Math.round(v.calculated_price.calculated_amount * 1.08),
        Math.round(v.calculated_price.original_amount * 1.08),
        region.currency_code
      ),
    })),
  };
}

function mapOfferForRegion(offer, regionId) {
  const region = getRegionById(regionId);
  if (region.currency_code === 'eur') return offer;
  return {
    ...offer,
    calculated_price: makePrice(
      Math.round(offer.calculated_price.calculated_amount * 1.08),
      Math.round(offer.calculated_price.original_amount * 1.08),
      region.currency_code
    ),
  };
}

const server = http.createServer(async (req, res) => {
  if (req.method === 'OPTIONS') {
    res.writeHead(204, {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Headers': 'Content-Type, Authorization, x-publishable-api-key',
      'Access-Control-Allow-Methods': 'GET, POST, PATCH, PUT, DELETE, OPTIONS',
    });
    return res.end();
  }

  const url = new URL(req.url || '/', `http://${HOST}:${PORT}`);
  const pathname = url.pathname.replace(/\/+$/, '') || '/';
  const query = parseQuery(url.searchParams);
  const method = req.method || 'GET';

  // Healthcheck
  if (method === 'GET' && pathname === '/health') {
    return sendJson(res, 200, { status: 'ok', mode: 'mercur-isolated-preview' });
  }

  // Regions
  if (method === 'GET' && pathname === '/store/regions') {
    return sendJson(res, 200, { regions: REGIONS, count: REGIONS.length });
  }
  const regionMatch = pathname.match(/^\/store\/regions\/([^/]+)$/);
  if (method === 'GET' && regionMatch) {
    const region = getRegionById(regionMatch[1]);
    return sendJson(res, 200, { region });
  }

  // Product Categories
  if (method === 'GET' && pathname === '/store/product-categories') {
    let list = CATEGORIES;
    if (query.handle) {
      const handles = asArray(query.handle);
      list = list.filter((c) => handles.includes(c.handle));
    }
    return sendJson(res, 200, { product_categories: list, count: list.length });
  }

  // Collections
  if (method === 'GET' && pathname === '/store/collections') {
    let list = COLLECTIONS;
    if (query.handle) {
      const handles = asArray(query.handle);
      list = list.filter((c) => handles.includes(c.handle));
    }
    const enriched = list.map((col) => ({
      ...col,
      products: PRODUCTS.filter((p) => p.collection_id === col.id),
    }));
    return sendJson(res, 200, { collections: enriched, count: enriched.length });
  }
  const colMatch = pathname.match(/^\/store\/collections\/([^/]+)$/);
  if (method === 'GET' && colMatch) {
    const col = COLLECTIONS.find((c) => c.id === colMatch[1] || c.handle === colMatch[1]);
    if (!col) return sendJson(res, 404, { message: 'Collection not found' });
    return sendJson(res, 200, {
      collection: { ...col, products: PRODUCTS.filter((p) => p.collection_id === col.id) },
    });
  }

  // Product Attributes (Search Facets)
  if (method === 'GET' && pathname === '/store/product-attributes') {
    return sendJson(res, 200, { product_attributes: PRODUCT_ATTRIBUTES, count: PRODUCT_ATTRIBUTES.length });
  }

  // Products
  if (method === 'GET' && pathname === '/store/products') {
    let list = [...PRODUCTS];
    if (query.handle) {
      const handles = asArray(query.handle);
      list = list.filter((p) => handles.includes(p.handle));
    }
    if (query.category_id) {
      const catIds = asArray(query.category_id);
      list = list.filter((p) => p.categories.some((c) => catIds.includes(c.id)));
    }
    if (query.collection_id) {
      const colIds = asArray(query.collection_id);
      list = list.filter((p) => colIds.includes(p.collection_id));
    }
    if (query.seller_id) {
      const sellerIds = asArray(query.seller_id);
      const sellerProductIds = new Set(OFFERS.filter((o) => sellerIds.includes(o.seller_id)).map((o) => o.product_id));
      list = list.filter((p) => sellerProductIds.has(p.id));
    }
    if (query.q) {
      const qLower = String(query.q).toLowerCase();
      list = list.filter(
        (p) =>
          p.title.toLowerCase().includes(qLower) ||
          p.description.toLowerCase().includes(qLower) ||
          p.tags.some((t) => t.value.toLowerCase().includes(qLower))
      );
    }
    if (query.attributes && typeof query.attributes === 'object') {
      for (const [attrHandle, rawVals] of Object.entries(query.attributes)) {
        const vals = asArray(rawVals).map((v) => String(v).toLowerCase());
        list = list.filter((p) =>
          p.attribute_values.some(
            (av) => av.attribute.handle === attrHandle && vals.includes(av.value.toLowerCase())
          )
        );
      }
    }

    const totalCount = list.length;
    const offset = Number(query.offset || 0);
    const limit = Number(query.limit || 12);
    const paged = list.slice(offset, offset + limit).map((p) => mapProductForRegion(p, query.region_id));
    return sendJson(res, 200, { products: paged, count: totalCount, offset, limit });
  }

  // Offers
  if (method === 'GET' && pathname === '/store/offers') {
    let list = [...OFFERS];
    if (query.product_id) {
      const pids = asArray(query.product_id);
      list = list.filter((o) => pids.includes(o.product_id));
    }
    if (query.seller_id) {
      const sids = asArray(query.seller_id);
      list = list.filter((o) => sids.includes(o.seller_id));
    }
    const totalCount = list.length;
    const offset = Number(query.offset || 0);
    const limit = Number(query.limit || 50);
    const paged = list.slice(offset, offset + limit).map((o) => mapOfferForRegion(o, query.region_id));
    return sendJson(res, 200, { offers: paged, count: totalCount });
  }
  const offerMatch = pathname.match(/^\/store\/offers\/([^/]+)$/);
  if (method === 'GET' && offerMatch) {
    const offer = OFFERS.find((o) => o.id === offerMatch[1]);
    if (!offer) return sendJson(res, 404, { message: 'Offer not found' });
    return sendJson(res, 200, { offer: mapOfferForRegion(offer, query.region_id) });
  }

  // Sellers
  if (method === 'GET' && pathname === '/store/sellers') {
    let list = SELLERS;
    if (query.handle) {
      const handles = asArray(query.handle);
      list = list.filter((s) => handles.includes(s.handle));
    }
    return sendJson(res, 200, { sellers: list, count: list.length });
  }

  // Carts: Create
  if (method === 'POST' && pathname === '/store/carts') {
    const body = await readBody(req);
    const cart = createCart(body.region_id || 'reg_eu');
    return sendJson(res, 200, { cart });
  }

  // Carts: Retrieve / Update
  const cartMatch = pathname.match(/^\/store\/carts\/([^/]+)$/);
  if (cartMatch) {
    const cartId = cartMatch[1];
    let cart = CARTS.get(cartId);
    if (!cart) {
      if (method === 'GET') return sendJson(res, 404, { message: 'Cart not found' });
      cart = createCart('reg_eu');
      cart.id = cartId;
      CARTS.set(cartId, cart);
    }
    if (method === 'GET') {
      return sendJson(res, 200, { cart: recalcCart(cart) });
    }
    if (method === 'POST') {
      const body = await readBody(req);
      if (body.region_id) {
        const reg = getRegionById(body.region_id);
        cart.region_id = reg.id;
        cart.region = reg;
        cart.currency_code = reg.currency_code;
      }
      if (body.email !== undefined) cart.email = body.email;
      if (body.shipping_address) cart.shipping_address = body.shipping_address;
      if (body.billing_address) cart.billing_address = body.billing_address;
      if (Array.isArray(body.promo_codes)) {
        cart.promotions = body.promo_codes.map((code) => ({ id: `promo_${code}`, code }));
      }
      return sendJson(res, 200, { cart: recalcCart(cart) });
    }
  }

  // Carts: Add Line Item
  const lineItemsMatch = pathname.match(/^\/store\/carts\/([^/]+)\/line-items$/);
  if (method === 'POST' && lineItemsMatch) {
    const cart = CARTS.get(lineItemsMatch[1]) || createCart('reg_eu');
    const body = await readBody(req);
    const offer = OFFERS.find((o) => o.id === body.offer_id) || OFFERS[0];
    const product = PRODUCTS.find((p) => p.id === offer.product_id) || PRODUCTS[0];
    const unitPrice = offer.calculated_price.calculated_amount;
    const qty = Number(body.quantity || 1);

    const existing = cart.items.find((i) => i.metadata?.offer_id === offer.id);
    if (existing) {
      existing.quantity += qty;
      existing.subtotal = existing.unit_price * existing.quantity;
      existing.total = existing.subtotal;
    } else {
      cart.items.push({
        id: `li_${crypto.randomBytes(5).toString('hex')}`,
        title: product.title,
        product_title: product.title,
        product_handle: product.handle,
        product_id: product.id,
        variant_id: offer.variant_id,
        variant_title: offer.variant.title,
        thumbnail: product.thumbnail,
        quantity: qty,
        unit_price: unitPrice,
        subtotal: unitPrice * qty,
        total: unitPrice * qty,
        tax_total: Math.round(unitPrice * qty * 0.19),
        variant: offer.variant,
        product,
        offer,
        metadata: { offer_id: offer.id },
      });
    }
    return sendJson(res, 200, { cart: recalcCart(cart) });
  }

  // Carts: Update / Delete Line Item
  const singleLineMatch = pathname.match(/^\/store\/carts\/([^/]+)\/line-items\/([^/]+)$/);
  if (singleLineMatch) {
    const cart = CARTS.get(singleLineMatch[1]);
    if (!cart) return sendJson(res, 404, { message: 'Cart not found' });
    const lineId = singleLineMatch[2];
    if (method === 'POST') {
      const body = await readBody(req);
      const item = cart.items.find((i) => i.id === lineId);
      if (item) {
        item.quantity = Math.max(1, Number(body.quantity || 1));
        item.subtotal = item.unit_price * item.quantity;
        item.total = item.subtotal;
      }
      return sendJson(res, 200, { cart: recalcCart(cart) });
    }
    if (method === 'DELETE') {
      cart.items = cart.items.filter((i) => i.id !== lineId);
      return sendJson(res, 200, { deleted: true, parent: recalcCart(cart) });
    }
  }

  // Carts: Shipping Methods
  const cartShipMatch = pathname.match(/^\/store\/carts\/([^/]+)\/shipping-methods$/);
  if (cartShipMatch) {
    const cart = CARTS.get(cartShipMatch[1]);
    if (!cart) return sendJson(res, 404, { message: 'Cart not found' });
    if (method === 'POST') {
      const body = await readBody(req);
      const optId = body.option_id || 'so_standard';
      const amount = optId.includes('express') ? 15 : 8;
      cart.shipping_methods = [
        {
          id: `sm_${crypto.randomBytes(4).toString('hex')}`,
          shipping_option_id: optId,
          name: optId.includes('express') ? 'Express Courier (1-2 days)' : 'Standard Shipping (3-5 days)',
          amount,
        },
      ];
      return sendJson(res, 200, { cart: recalcCart(cart) });
    }
    if (method === 'DELETE') {
      cart.shipping_methods = [];
      return sendJson(res, 200, { cart: recalcCart(cart) });
    }
  }

  // Carts: Complete Order (Preview only)
  const completeMatch = pathname.match(/^\/store\/carts\/([^/]+)\/complete$/);
  if (method === 'POST' && completeMatch) {
    const cart = CARTS.get(completeMatch[1]);
    if (!cart) return sendJson(res, 404, { message: 'Cart not found' });
    const orderGroupId = `og_${crypto.randomBytes(5).toString('hex')}`;
    const orderId = `ord_${crypto.randomBytes(5).toString('hex')}`;
    const order = {
      id: orderId,
      display_id: 1001,
      status: 'pending',
      currency_code: cart.currency_code,
      email: cart.email || 'preview@mercur.local',
      items: cart.items,
      shipping_address: cart.shipping_address,
      shipping_total: cart.shipping_subtotal,
      subtotal: cart.item_subtotal,
      tax_total: cart.tax_total,
      total: cart.total,
      seller: SELLERS[0],
      order_group: { id: orderGroupId },
      created_at: new Date().toISOString(),
    };
    const orderGroup = {
      id: orderGroupId,
      display_id: 1001,
      orders: [order],
      total: cart.total,
      currency_code: cart.currency_code,
      created_at: new Date().toISOString(),
    };
    ORDERS.set(orderId, order);
    ORDER_GROUPS.set(orderGroupId, orderGroup);
    return sendJson(res, 200, { type: 'order', order_group: orderGroup, order });
  }

  // Shipping Options
  if (method === 'GET' && pathname === '/store/shipping-options') {
    const grouped = {};
    for (const s of SELLERS) {
      grouped[s.id] = [
        {
          id: `so_standard_${s.id}`,
          name: 'Standard Courier (3-5 days)',
          amount: 8,
          price_type: 'flat',
          seller_id: s.id,
          seller_name: s.name,
          seller: s,
        },
        {
          id: `so_express_${s.id}`,
          name: 'Express Air (1-2 days)',
          amount: 15,
          price_type: 'flat',
          seller_id: s.id,
          seller_name: s.name,
          seller: s,
        },
      ];
    }
    return sendJson(res, 200, { shipping_options: grouped });
  }

  // Payment Providers & Collections
  if (method === 'GET' && pathname === '/store/payment-providers') {
    return sendJson(res, 200, {
      payment_providers: [{ id: 'pp_system_default', is_enabled: true }],
    });
  }
  if (method === 'POST' && pathname === '/store/payment-collections') {
    const body = await readBody(req);
    const pc = { id: `pay_col_${crypto.randomBytes(4).toString('hex')}`, cart_id: body.cart_id, payment_sessions: [] };
    const cart = CARTS.get(body.cart_id);
    if (cart) cart.payment_collection = pc;
    return sendJson(res, 200, { payment_collection: pc });
  }
  const paySessMatch = pathname.match(/^\/store\/payment-collections\/([^/]+)\/payment-sessions$/);
  if (method === 'POST' && paySessMatch) {
    const body = await readBody(req);
    const session = {
      id: `ps_${crypto.randomBytes(4).toString('hex')}`,
      provider_id: body.provider_id || 'pp_system_default',
      status: 'pending',
      data: {},
    };
    return sendJson(res, 200, {
      payment_collection: { id: paySessMatch[1], payment_sessions: [session] },
    });
  }

  // Auth & Customer (preview-only)
  if (method === 'POST' && pathname.startsWith('/auth/customer/emailpass')) {
    return sendJson(res, 200, { token: 'mercur_preview_demo_token' });
  }
  if (method === 'GET' && pathname === '/store/customers/me') {
    if (!req.headers.authorization) {
      return sendJson(res, 401, { message: 'Unauthorized' });
    }
    return sendJson(res, 200, { customer: DEMO_CUSTOMER });
  }
  if (method === 'GET' && pathname === '/store/orders') {
    return sendJson(res, 200, { orders: Array.from(ORDERS.values()) });
  }
  const orderGroupMatch = pathname.match(/^\/store\/order-groups\/([^/]+)$/);
  if (method === 'GET' && orderGroupMatch) {
    const og = ORDER_GROUPS.get(orderGroupMatch[1]);
    if (!og) return sendJson(res, 404, { message: 'Order group not found' });
    return sendJson(res, 200, { order_group: og });
  }
  if (method === 'GET' && pathname === '/store/return-reasons') {
    return sendJson(res, 200, { return_reasons: [] });
  }

  return sendJson(res, 404, { message: `Preview endpoint not implemented: ${method} ${pathname}` });
});

server.listen(PORT, HOST, () => {
  console.log(`[mercur-preview-api] Isolated Mercur Store API preview responder listening on http://${HOST}:${PORT}`);
});
