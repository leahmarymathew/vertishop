export { merchants } from "./merchants";
export type { Merchant, NewMerchant } from "./merchants";

export { products, variants } from "./products";
export type { Product, NewProduct, Variant, NewVariant } from "./products";

export { orders, orderItems } from "./orders";
export type {
  Order,
  NewOrder,
  OrderItem,
  NewOrderItem,
  OrderStatus,
  ShippingAddress,
} from "./orders";

export { payouts, videos } from "./payouts";
export type {
  Payout,
  NewPayout,
  Video,
  NewVideo,
  PayoutStatus,
} from "./payouts";

import { relations } from "drizzle-orm";
import { merchants } from "./merchants";
import { products, variants } from "./products";
import { orders, orderItems } from "./orders";
import { payouts, videos } from "./payouts";

export const merchantsRelations = relations(merchants, ({ many }) => ({
  products: many(products),
  orders: many(orders),
  payouts: many(payouts),
  videos: many(videos),
}));

export const productsRelations = relations(products, ({ one, many }) => ({
  merchant: one(merchants, {
    fields: [products.merchantId],
    references: [merchants.id],
  }),
  variants: many(variants),
  videos: many(videos),
}));

export const variantsRelations = relations(variants, ({ one, many }) => ({
  product: one(products, {
    fields: [variants.productId],
    references: [products.id],
  }),
  orderItems: many(orderItems),
}));

export const ordersRelations = relations(orders, ({ one, many }) => ({
  merchant: one(merchants, {
    fields: [orders.merchantId],
    references: [merchants.id],
  }),
  items: many(orderItems),
  payout: one(payouts, {
    fields: [orders.id],
    references: [payouts.orderId],
  }),
}));

export const orderItemsRelations = relations(orderItems, ({ one }) => ({
  order: one(orders, {
    fields: [orderItems.orderId],
    references: [orders.id],
  }),
  variant: one(variants, {
    fields: [orderItems.variantId],
    references: [variants.id],
  }),
}));

export const payoutsRelations = relations(payouts, ({ one }) => ({
  merchant: one(merchants, {
    fields: [payouts.merchantId],
    references: [merchants.id],
  }),
  order: one(orders, {
    fields: [payouts.orderId],
    references: [orders.id],
  }),
}));

export const videosRelations = relations(videos, ({ one }) => ({
  product: one(products, {
    fields: [videos.productId],
    references: [products.id],
  }),
  merchant: one(merchants, {
    fields: [videos.merchantId],
    references: [merchants.id],
  }),
}));
