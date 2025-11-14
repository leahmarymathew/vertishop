import { NextRequest, NextResponse } from "next/server";
import { createConnectAccount, createAccountLink } from "@/lib/stripe";
import { db } from "@/lib/db";
import { merchants } from "@/db/schema";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";

export const runtime = "nodejs";

const requestSchema = z.object({
  merchantId: z.string().uuid("merchantId must be a valid UUID"),
});

export async function POST(request: NextRequest) {
  const supabase = await createClient();
  const {
    data: { session },
  } = await supabase.auth.getSession();

  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const parsed = requestSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Validation failed", details: parsed.error.flatten() },
      { status: 422 }
    );
  }

  const { merchantId } = parsed.data;

  const [merchant] = await db
    .select()
    .from(merchants)
    .where(eq(merchants.id, merchantId))
    .limit(1);

  if (!merchant) {
    return NextResponse.json({ error: "Merchant not found" }, { status: 404 });
  }

  const appBaseUrl =
    process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000";
  const returnUrl = `${appBaseUrl}/merchant/onboarding/complete?merchantId=${merchantId}`;
  const refreshUrl = `${appBaseUrl}/merchant/onboarding/refresh?merchantId=${merchantId}`;

  try {
    // If merchant already has a Stripe account, just create a new account link
    if (merchant.stripeAccountId) {
      const accountLink = await createAccountLink(
        merchant.stripeAccountId,
        returnUrl,
        refreshUrl
      );
      return NextResponse.json({ url: accountLink.url });
    }

    // Create a new Express Connect account
    const account = await createConnectAccount(merchant.email, merchantId);

    // Store the Stripe account ID
    await db
      .update(merchants)
      .set({ stripeAccountId: account.id, updatedAt: new Date() })
      .where(eq(merchants.id, merchantId));

    const accountLink = await createAccountLink(
      account.id,
      returnUrl,
      refreshUrl
    );

    return NextResponse.json({ url: accountLink.url, accountId: account.id });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Failed to create Connect account";
    console.error("[POST /api/stripe/connect] Error:", message);
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
