export type Paged<T> = { items: T[]; total: number; page: number; pageSize: number };

export type UserInfo = {
  id: number;
  fullName: string;
  userName: string | null;
  phone: string | null;
  email: string | null;
  roles: string[];
  permissions: string[];
};
export type AuthResponse = { token: string; expires: string; user: UserInfo };

export type OrderStatus = 'Pending' | 'Paid' | 'Processing' | 'Shipped' | 'Delivered' | 'Cancelled' | 'Refunded';

export type OrderListItem = {
  id: number;
  number: string;
  status: OrderStatus;
  total: number;
  fullName: string;
  phone: string;
  createdAt: string;
  paidAt: string | null;
};

export type OrderDetail = {
  id: number;
  number: string;
  status: OrderStatus;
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
  lat?: number | null;
  lng?: number | null;
  paymentRef: string | null;
  createdAt: string;
  paidAt: string | null;
  items: { productId: number | null; name: string; sku: string; unitPrice: number; quantity: number }[];
};

export type Dashboard = {
  productsCount: number;
  ordersToday: number;
  pendingOrders: number;
  revenue30Days: number;
  customersCount: number;
  last14Days: { date: string; revenue: number; orders: number }[];
  lowStock: { id: number; sku: string; name: string | null; stock: number }[];
  recentOrders: OrderListItem[];
};

export type AdminProductListItem = {
  id: number;
  sku: string;
  name: string | null;
  price: number;
  salePrice: number | null;
  stock: number;
  isPublished: boolean;
  image: string | null;
  createdAt: string;
  barcode: string | null;
  needsReview: boolean;
  missingFromFeed: boolean;
  categoryId: number | null;
  suggestedCategoryId: number | null;
  suggestedCategoryName: string | null;
};

export type ProductSyncRun = {
  id: number;
  startedAt: string;
  finishedAt: string | null;
  status: 'Running' | 'Succeeded' | 'Failed';
  trigger: 'Schedule' | 'Manual';
  fetched: number;
  created: number;
  updated: number;
  unchanged: number;
  skipped: number;
  notInFeed: number;
  error: string | null;
  warnings: string | null;
};

export type ProductSyncStatus = {
  configured: boolean;
  running: boolean;
  enabled: boolean;
  intervalMinutes: number;
  pendingReview: number;
  missingFromFeed: number;
  runs: ProductSyncRun[];
};

export type ProductTranslation = {
  lang: string;
  name: string;
  slug: string | null;
  shortDescription: string | null;
  description: string | null;
  seoTitle: string | null;
  seoDescription: string | null;
};

export type ProductDetail = {
  id: number;
  sku: string;
  price: number;
  salePrice: number | null;
  stock: number;
  isPublished: boolean;
  categoryId: number | null;
  categoryIds?: number[];
  translations: ProductTranslation[];
  images: string[];
};

export type CategoryItem = {
  id: number;
  parentId: number | null;
  sortOrder: number;
  isActive: boolean;
  name: string | null;
  productCount: number;
};

export type CategoryTranslation = { lang: string; name: string; slug: string | null; description: string | null };
export type CategoryDetail = {
  imageUrl?: string | null;
  id: number;
  parentId: number | null;
  sortOrder: number;
  isActive: boolean;
  translations: CategoryTranslation[];
};

export type Media = { id: number; url: string; originalName: string; contentType: string; size: number; createdAt: string };

/** What the API's image-AI service reports; keys themselves never leave the server. */
export type ImageAiStatus = {
  enabled: boolean;
  removeBgReady: boolean;
  openAiReady: boolean;
  hasRemoveBgKey: boolean;
  hasOpenAiKey: boolean;
  baseUrl: string;
  model: string;
};

export const LANGS = [
  { code: 'fa', label: 'فارسی' },
  { code: 'en', label: 'English' },
] as const;

// ---------- roles, users ----------
export type PermissionDef = { key: string; group: string; label: string };
export type RoleRow = { id: number; name: string; isSystem: boolean; userCount: number; permissions: string[] };
export type RoleLookup = { id: number; name: string };
export type UserRow = {
  id: number;
  fullName: string;
  userName: string | null;
  email: string | null;
  phone: string | null;
  roles: string[];
  isDisabled: boolean;
  createdAt: string;
};

// ---------- content ----------
export type L10n = Record<string, string>;

/** Per-slide appearance: what to show, colours (hex or null = default) and text alignment. */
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
  /** all | desktop | mobile — where the slide is shown. */
  device: 'all' | 'desktop' | 'mobile';
};

export type SlideForm = {
  imageUrl: string;
  linkUrl: string | null;
  title: L10n;
  subtitle: L10n;
  buttonText: L10n;
  style?: SlideStyle | null;
};
export type SliderRow = { id: number; name: string; isActive: boolean; slideCount: number };
export type SliderDetail = { id: number; name: string; isActive: boolean; slides: SlideForm[] };

export type BannerRow = { id: number; name: string; imageUrl: string; linkUrl: string | null; title: L10n; isActive: boolean };
export type TextRow = { id: number; name: string; key: string; content: L10n; isActive: boolean };

// ---------- footer designer ----------
export type FooterElementType =
  | 'heading'
  | 'text'
  | 'links'
  | 'contact'
  | 'logo'
  | 'newsletter'
  | 'socials'
  | 'image'
  | 'html';
export type FooterSize = 'sm' | 'md' | 'lg' | 'xl';
export type FooterAlign = 'start' | 'center' | 'end';
export type FooterLinkItem = { text: L10n; link: string | null };
export type FooterContactItem = { icon: string; text: L10n; link: string | null };
export type FooterElement = {
  type: FooterElementType;
  /** Only the keys that belong to `type` are kept when saved. */
  config: {
    text?: L10n;
    items?: FooterLinkItem[] | FooterContactItem[];
    logo?: boolean;
    textOn?: boolean;
    imageUrl?: string;
    /** Sanitized by the API: allowlisted tags/attributes only. */
    html?: string;
    size?: FooterSize;
    align?: FooterAlign | null;
  };
};
export type FooterColumn = { width: number; elements: FooterElement[] };
export type FooterSocial = { network: string; url: string };
export type FooterLayout = {
  id?: number;
  isActive: boolean;
  theme: 'dark' | 'custom';
  headingColor: string | null;
  linkColor: string | null;
  background: L10n;
  textColor: L10n;
  mutedColor: L10n;
  copyright: L10n;
  pageSlug: L10n;
  columns: FooterColumn[];
  socials: FooterSocial[];
};

export type PageRow = {
  id: number;
  title: string | null;
  slug: string | null;
  isPublished: boolean;
  isHome: boolean;
  blockCount: number;
  createdAt: string;
};
export type PageTranslationForm = { lang: string; title: string; slug: string | null; seoTitle: string | null; seoDescription: string | null };
export type BlockForm = { type: string; isActive: boolean; config: Record<string, unknown> };
export type PageDetail = { id: number; isPublished: boolean; isHome: boolean; translations: PageTranslationForm[]; blocks: BlockForm[] };

// ---------- stories ----------
export type StoryRow = { id: number; name: string; isActive: boolean; sortOrder: number; itemCount: number; expiresAt: string | null };
export type StoryItemForm = { imageUrl: string; linkUrl: string | null; caption: L10n; durationSec: number };
export type StoryDetail = {
  id: number;
  name: string;
  isActive: boolean;
  sortOrder: number;
  coverUrl: string;
  title: L10n;
  expiresAt: string | null;
  items: StoryItemForm[];
};
