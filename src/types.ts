/**
 * Parameters of a stored message. Resolved when shown: `product` → product id, `who` → account id,
 * `price` / `min` → money; everything else is printed as is (numbers in the reader's locale).
 */
export type MsgParams = Record<string, string | number>;

export type Role = 'buyer' | 'supplier';

export interface Account {
  id: string;
  role: Role;
  company: string;
  person: string;
  city: string;
  bot: boolean;
  /** Supplier assortment: only these products can be put up or bid on. */
  productIds: string[];
  /** When the account appeared on the platform (bots join over time). */
  joinedAt?: number;
  /** Buyer reliability: paid invoices vs refused / expired ones. */
  paid?: number;
  failed?: number;
  /** Failures in a row; two in a row block the buyer for a while. */
  strikes?: number;
  blockedUntil?: number;
}

export interface Product {
  id: string;
  name: string;
  category: string;
  unit: string;
  /** Regular (pre-sale) price; Black Friday discounts are shown against it. */
  basePrice: number;
}

export interface Bid {
  id: string;
  supplierId: string;
  price: number;
  ts: number;
}

/**
 * Order lifecycle: reserved while the auction runs (no status) → `pending` invoice after it ends
 * → `paid`, or `refused` by the buyer, or `expired` when the payment time runs out.
 */
export type OrderStatus = 'pending' | 'paid' | 'refused' | 'expired';

export interface Order {
  id: string;
  buyerId: string;
  qty: number;
  ts: number;
  status?: OrderStatus;
  /** Payment deadline of a pending invoice. */
  payBy?: number;
  /** When the invoice was paid / refused / expired. */
  closedAt?: number;
  /** The units came from the waiting list after someone else refused. */
  fromWaitlist?: boolean;
  /** Hidden bot behaviour: when and how a bot buyer reacts to its invoice. */
  plan?: 'pay' | 'refuse' | 'ghost';
  actAt?: number;
}

export interface Waiter {
  buyerId: string;
  qty: number;
  ts: number;
}

export interface Lot {
  id: string;
  number: number;
  productId: string;
  ownerId: string;
  startPrice: number;
  step: number;
  startAt: number;
  endAt: number;
  /** Suppliers taking part. Each has a minimum price the system will auto-bid down to. */
  participants: Participant[];
  /** Total quantity on sale; buyers race to claim it. */
  volume: number;
  /** Hidden: how long bot buyers would need to claim the whole volume, ms. */
  fillMs: number;
  /** Bids in chronological order; every bid is strictly lower than the previous one. */
  bids: Bid[];
  orders: Order[];
  /** Buyers who came too late; they get units that others refused, in order of arrival. */
  waitlist: Waiter[];
  /** Units that nobody paid for and that went back to the winning seller. */
  returned: number;
  /** The winning seller has put the returned units up again. */
  relaunched?: boolean;
  /** Set once the end of the lot has been announced in the feed. */
  settled: boolean;
}

/**
 * Reverse proxy bidding: while `auto`, the system undercuts competitors on the supplier's behalf,
 * never going below `minPrice`. When a competitor goes lower, a person's participation becomes `paused`
 * and they get a notice to continue (lower the minimum) or leave.
 */
export interface Participant {
  supplierId: string;
  minPrice: number;
  status: 'auto' | 'paused' | 'out';
}

/**
 * `below-min` — a competitor went below a seller's minimum (actionable: continue the auction).
 * The others are payment events for sellers and buyers.
 */
export type NoticeKind = 'below-min' | 'refused' | 'expired' | 'returned' | 'offer' | 'missed' | 'blocked';

export interface Notice {
  id: string;
  kind: NoticeKind;
  accountId: string;
  lotId: string;
  ts: number;
  /** Translation key and its parameters: the text is rendered in the reader's language (see i18n/names.ts). */
  key: string;
  params: MsgParams;
  /** For `below-min`: competitor's price that went below the minimum. */
  price?: number;
  minPrice?: number;
  read: boolean;
}

export type FeedKind = 'bid' | 'order' | 'lot' | 'end' | 'join';

export interface FeedItem {
  id: string;
  ts: number;
  kind: FeedKind;
  lotId: string;
  key: string;
  params: MsgParams;
}

export interface DB {
  v: number;
  seq: number;
  lotSeq: number;
  products: Product[];
  accounts: Account[];
  lots: Lot[];
  feed: FeedItem[];
  notices: Notice[];
  /** End of the Black Friday sale (for the banner countdown). */
  saleEndsAt: number;
}

export interface Session {
  role: Role;
  buyerId: string;
  supplierId: string;
}
