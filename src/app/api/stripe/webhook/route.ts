import { NextRequest, NextResponse } from "next/server";
import { stripe } from "@/lib/stripe";
import { db } from "@/lib/db";
import { orders, payouts, merchants } from "@/db/schema";
import { eq } from "drizzle-orm";
import type Stripe from "stripe";

export const runtime = "nodejs";

// Required for raw body access with Stripe signature verification
export const dynamic = "force-dynamic";

export async function POST(request: NextRequest) {
  const body = await request.text();
  const sig = request.headers.get("stripe-signature");
  const webhookSecret = process.env.STRIPE_WEBHOOK_SECRET;

  if (!sig) {
    return NextResponse.json(
      { error: "Missing stripe-signature header" },
      { status: 400 }
    );
  }

  if (!webhookSecret) {
    console.error("[Stripe Webhook] STRIPE_WEBHOOK_SECRET is not set");
    return NextResponse.json(
      { error: "Webhook secret not configured" },
      { status: 500 }
    );
  }

  let event: Stripe.Event;

  try {
    event = stripe.webhooks.constructEvent(body, sig, webhookSecret);
  } catch (err) {
    const message = err instanceof Error ? err.message : "Unknown error";
    console.error("[Stripe Webhook] Signature verification failed:", message);
    return NextResponse.json(
      { error: `Webhook signature verification failed: ${message}` },
      { status: 400 }
    );
  }

  try {
    switch (event.type) {
      case "payment_intent.succeeded": {
        const paymentIntent = event.data.object as Stripe.PaymentIntent;
        await handlePaymentIntentSucceeded(paymentIntent);
        break;
      }

      case "account.updated": {
        const account = event.data.object as Stripe.Account;
        await handleAccountUpdated(account);
        break;
      }

      case "transfer.failed": {
        const transfer = event.data.object as Stripe.Transfer;
        await handleTransferFailed(transfer);
        break;
      }

      default:
        // Not handled — return 200 to acknowledge receipt
        break;
    }

    return NextResponse.json({ received: true });
  } catch (err) {
    console.error(`[Stripe Webhook] Handler error for ${event.type}:`, err);
    return NextResponse.json(
      { error: "Webhook handler failed" },
      { status: 500 }
    );
  }
}

async function handlePaymentIntentSucceeded(
  paymentIntent: Stripe.PaymentIntent
): Promise<void> {
  const { id: stripePaymentIntentId } = paymentIntent;

  const [order] = await db
    .select()
    .from(orders)
    .where(eq(orders.stripePaymentIntentId, stripePaymentIntentId))
    .limit(1);

  if (!order) {
    console.warn(
      `[Webhook] No order found for PaymentIntent ${stripePaymentIntentId}`
    );
    return;
  }

  if (order.status === "paid") {
    // Idempotency: already processed
    return;
  }

  // Mark order as paid
  await db
    .update(orders)
    .set({ status: "paid", updatedAt: new Date() })
    .where(eq(orders.id, order.id));

  // Look up merchant's Stripe account
  const [merchant] = await db
    .select({
      id: merchants.id,
      stripeAccountId: merchants.stripeAccountId,
      stripeOnboardingComplete: merchants.stripeOnboardingComplete,
    })
    .from(merchants)
    .where(eq(merchants.id, order.merchantId))
    .limit(1);

  if (!merchant?.stripeAccountId || !merchant.stripeOnboardingComplete) {
    // Create pending payout record — will be processed once merchant onboards
    await db.insert(payouts).values({
      merchantId: order.merchantId,
      orderId: order.id,
      amountInCents: order.sellerPayoutInCents,
      currency: order.currency,
      status: "pending",
    });
    console.warn(
      `[Webhook] Merchant ${order.merchantId} not fully onboarded — payout queued`
    );
    return;
  }

  // Transfer seller's share to their Connect account
  try {
    const transfer = await stripe.transfers.create({
      amount: order.sellerPayoutInCents,
      currency: order.currency,
      destination: merchant.stripeAccountId,
      metadata: {
        vertishop_order_id: order.id,
        vertishop_merchant_id: merchant.id,
      },
    });

    await db.insert(payouts).values({
      merchantId: order.merchantId,
      orderId: order.id,
      stripeTransferId: transfer.id,
      amountInCents: order.sellerPayoutInCents,
      currency: order.currency,
      status: "completed",
    });
  } catch (err) {
    const reason = err instanceof Error ? err.message : "Transfer failed";
    console.error(
      `[Webhook] Transfer to merchant ${merchant.id} failed:`,
      reason
    );

    await db.insert(payouts).values({
      merchantId: order.merchantId,
      orderId: order.id,
      amountInCents: order.sellerPayoutInCents,
      currency: order.currency,
      status: "failed",
      failureReason: reason,
    });
  }
}

async function handleAccountUpdated(account: Stripe.Account): Promise<void> {
  const { id: stripeAccountId } = account;
  const isOnboarded =
    account.charges_enabled &&
    account.payouts_enabled &&
    account.details_submitted;

  await db
    .update(merchants)
    .set({
      stripeOnboardingComplete: isOnboarded,
      updatedAt: new Date(),
    })
    .where(eq(merchants.stripeAccountId, stripeAccountId));
}

async function handleTransferFailed(transfer: Stripe.Transfer): Promise<void> {
  const { id: stripeTransferId } = transfer;
  const failureMessage =
    typeof transfer.metadata?.failure_message === "string"
      ? transfer.metadata.failure_message
      : "Transfer failed";

  await db
    .update(payouts)
    .set({
      status: "failed",
      failureReason: failureMessage,
    })
    .where(eq(payouts.stripeTransferId, stripeTransferId));
}
