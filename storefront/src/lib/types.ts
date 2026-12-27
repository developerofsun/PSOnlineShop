export type ProductListItem = {
  id: number;
  sku: string;
  price: number;
  salePrice: number | null;
  stock: number;
  name: string | null;
  slug: string | null;
  image: string | null;
};

export type Paged<T> = { items: T[]; total: number; page: number; pageSize: number };

export type CategoryItem = {
  id: number;
  parentId: number | null;
  name: string | null;
  slug: string | null;
  productCount: number;
  imageUrl?: string | null;
};

export type ProductDetail = {
  id: number;
  sku: string;
  price: number;
  salePrice: number | null;
  stock: number;
  name: string;
  slug: string;
  shortDescription: string | null;
  description: string | null;
  seoTitle: string | null;
  seoDescription: string | null;
  category: { id: number; name: string | null; slug: string | null } | null;
  images: string[];
  alternates: Record<string, string>;
  /** Approved reviews only. */
  rating: number | null;
  reviewCount: number;
};

// ---------- product reviews ----------
export type ProductReview = { id: number; author: string; rating: number; body: string; createdAt: string };

/**
 * Reviews of one product. `distribution` holds the count of each score, from 1 to 5.
 * `enabled` is false when the shop turned reviews off: show nothing in that case.
 */
export type ProductReviews = {
  enabled: boolean;
  average: number | null;
  count: number;
  distribution: number[];
  items: ProductReview[];
};

export type OrderDetail = {
  id: number;
  number: string;
  status: string;
  subtotal: number;
  shippingCost: number;
  total: number;
  fullName: string;
  phone: string;
  province: string;
  city: string;
  address: string;
  postalCode: string;
  note: string | null;
  paymentRef: string | null;
  createdAt: string;
  paidAt: string | null;
  items: { productId: number | null; name: string; sku: string; unitPrice: number; quantity: number }[];
};

// ---------- content (pages, blocks) ----------
/** Per-slide appearance. Colours are hex or null; textAlign is a logical CSS alignment. */
export type SlideStyle = {
  showText: boolean;
  showButton: boolean;
  showBackground: boolean;
  backgroundColor: string | null;
  overlayColor: string | null;
  textColor: string | null;
  buttonColor: string | null;
  buttonTextColor: string | null;
  textAlign: 'start' | 'center' | 'end';
  /** Screens this slide is shown on; missing means everywhere. */
  device?: 'all' | 'desktop' | 'mobile';
};

export type SlideDto = {
  imageUrl: string;
  linkUrl: string | null;
  title: string | null;
  subtitle: string | null;
  buttonText: string | null;
  style?: SlideStyle | null;
};

/**
 * Every block can be limited to desktop or mobile screens, and can be given a background panel
 * (Pages → block → background in the admin).
 */
type BlockBase = {
  id: number;
  device?: 'all' | 'desktop' | 'mobile';
  /** "mint" | "green" | "sand" | "dark" | "custom" | "image"; missing means no panel. */
  background?: string | null;
  /** Uploaded picture painted behind the block when background is "image". */
  backgroundImage?: string | null;
  /** Hex text colour for the block's headings and links; missing keeps the theme colours. */
  foreground?: string | null;
};

export type BlockDto = BlockBase &
  (
    | { type: 'slider'; data: { slides: SlideDto[] } }
    | { type: 'banner'; data: { imageUrl: string; linkUrl: string | null; title: string | null } }
    | { type: 'text'; data: { text: string | null } }
    | {
        type: 'products';
        data: {
          title: string | null;
          categorySlug: string | null;
          items: ProductListItem[];
          /** "HH:mm" — the block's countdown ends at this time every day; null = no timer. */
          dealDailyAt?: string | null;
          /** Timer panel colours (hex) and texts chosen in the admin; missing keeps the defaults. */
          timerBackground?: string | null;
          timerForeground?: string | null;
          timerTitle?: string | null;
          timerSub?: string | null;
        };
      }
    | {
        type: 'categories';
        data: {
          title: string | null;
          items: CategoryItem[];
          /** Square sizes and spacing chosen in the admin; missing = built-in defaults. */
          tileWidth?: number | null;
          tileWidthMobile?: number | null;
          /** 0 = the picture fills the card. */
          imageSize?: number | null;
          imageSizeMobile?: number | null;
          cardPadding?: number | null;
          gap?: number | null;
          radius?: number | null;
        };
      }
  );

export type PublicPage = {
  id: number;
  title: string;
  slug: string;
  seoTitle: string | null;
  seoDescription: string | null;
  alternates: Record<string, string>;
  blocks: BlockDto[];
};

// ---------- catalog extras ----------
export type ProductsResult = Paged<ProductListItem> & { fuzzy: boolean };

export type ProductCompareItem = ProductListItem & { categoryName: string | null; shortDescription: string | null };

export type FacetCategory = { id: number; parentId: number | null; name: string | null; slug: string | null; count: number };
export type Facets = {
  categories: FacetCategory[];
  minPrice: number;
  maxPrice: number;
  inStockCount: number;
  onSaleCount: number;
  total: number;
};

export type SuggestResult = {
  products: ProductListItem[];
  categories: { id: number; name: string | null; slug: string | null }[];
};

// ---------- account ----------
export type Profile = { fullName: string; phone: string | null; email: string | null; createdAt: string };
export type Address = {
  id: number;
  title: string;
  fullName: string;
  phone: string;
  province: string;
  city: string;
  line: string;
  postalCode: string;
  isDefault: boolean;
  lat?: number | null;
  lng?: number | null;
};
export type Payment = { orderNumber: string; amount: number; reference: string | null; paidAt: string; status: string };
export type OrderListItem = {
  id: number;
  number: string;
  status: string;
  total: number;
  fullName: string;
  phone: string;
  createdAt: string;
  paidAt: string | null;
};

// ---------- stories, recommendations, assistant ----------
export type StoryItemDto = { imageUrl: string; caption: string | null; linkUrl: string | null; durationSec: number };
export type StoryGroup = { id: number; title: string | null; coverUrl: string; items: StoryItemDto[] };

export type RecommendationSection = { key: 'buyAgain' | 'forYou' | 'popular'; items: ProductListItem[] };

export type AssistantReply = {
  reply: string;
  products: ProductListItem[];
  links: { label: string; url: string }[];
  /** Follow-up questions the assistant offers after this answer. */
  suggestions?: string[] | null;
};
