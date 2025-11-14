import Stripe from "stripe";

const stripeSecretKey = process.env.STRIPE_SECRET_KEY;

if (!stripeSecretKey) {
  throw new Error("STRIPE_SECRET_KEY environment variable is not set");
}

export const stripe = new Stripe(stripeSecretKey, {
  apiVersion: "2024-12-18.acacia",
  typescript: true,
});

/**
 * Creates a Stripe Express Connect account for a new merchant.
 */
export async function createConnectAccount(
  email: string,
  merchantId: string
): Promise<Stripe.Account> {
  return stripe.accounts.create({
    type: "express",
    email,
    metadata: {
      vertishop_merchant_id: merchantId,
    },
    capabilities: {
      card_payments: { requested: true },
      transfers: { requested: true },
    },
    business_type: "individual",
    settings: {
      payouts: {
        schedule: {
          interval: "weekly",
          weekly_anchor: "friday",
        },
      },
    },
  });
}

/**
 * Generates an account link for Stripe Connect Express onboarding.
 */
export async function createAccountLink(
  accountId: string,
  returnUrl: string,
  refreshUrl: string
): Promise<Stripe.AccountLink> {
  return stripe.accountLinks.create({
    account: accountId,
    return_url: returnUrl,
    refresh_url: refreshUrl,
    type: "account_onboarding",
  });
}

/**
 * Creates a PaymentIntent with automatic transfer to merchant's Connect account.
 * The platform fee is retained; the rest is transferred to the seller.
 */
export async function createPaymentIntent(
  amountInCents: number,
  currency: string,
  merchantStripeAccountId: string,
  platformFeeInCents: number
): Promise<Stripe.PaymentIntent> {
  return stripe.paymentIntents.create({
    amount: amountInCents,
    currency,
    automatic_payment_methods: { enabled: true },
    transfer_data: {
      destination: merchantStripeAccountId,
    },
    application_fee_amount: platformFeeInCents,
  });
}

/**
 * Transfers funds to a merchant's connected account (used in webhook after payment succeeds).
 */
export async function transferToMerchant(
  amountInCents: number,
  currency: string,
  merchantStripeAccountId: string,
  orderId: string
): Promise<Stripe.Transfer> {
  return stripe.transfers.create({
    amount: amountInCents,
    currency,
    destination: merchantStripeAccountId,
    metadata: {
      vertishop_order_id: orderId,
    },
  });
}
