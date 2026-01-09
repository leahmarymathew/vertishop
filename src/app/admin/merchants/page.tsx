import { db } from "@/lib/db";
import { merchants, products, orders } from "@/db/schema";
import { eq, count, sum, desc } from "drizzle-orm";
import Image from "next/image";

export const dynamic = "force-dynamic";

async function getMerchants() {
  const rows = await db
    .select({
      id: merchants.id,
      name: merchants.name,
      slug: merchants.slug,
      email: merchants.email,
      avatarUrl: merchants.avatarUrl,
      stripeOnboardingComplete: merchants.stripeOnboardingComplete,
      commissionRate: merchants.commissionRate,
      createdAt: merchants.createdAt,
    })
    .from(merchants)
    .orderBy(desc(merchants.createdAt));

  // Get product counts per merchant
  const productCounts = await db
    .select({
      merchantId: products.merchantId,
      total: count(products.id),
    })
    .from(products)
    .groupBy(products.merchantId);

  // Get order counts and revenue per merchant
  const orderStats = await db
    .select({
      merchantId: orders.merchantId,
      orderCount: count(orders.id),
      totalRevenue: sum(orders.sellerPayoutInCents),
    })
    .from(orders)
    .where(eq(orders.status, "paid"))
    .groupBy(orders.merchantId);

  const productMap = new Map(productCounts.map((p) => [p.merchantId, p.total]));
  const orderMap = new Map(orderStats.map((o) => [o.merchantId, o]));

  return rows.map((merchant) => ({
    ...merchant,
    productCount: productMap.get(merchant.id) ?? 0,
    orderCount: orderMap.get(merchant.id)?.orderCount ?? 0,
    totalRevenueCents: Number(orderMap.get(merchant.id)?.totalRevenue ?? 0),
  }));
}

function formatCurrency(cents: number): string {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    minimumFractionDigits: 0,
  }).format(cents / 100);
}

function formatDate(date: Date): string {
  return new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  }).format(date);
}

export default async function AdminMerchantsPage() {
  const merchantList = await getMerchants();

  const onboardedCount = merchantList.filter(
    (m) => m.stripeOnboardingComplete
  ).length;

  return (
    <div className="px-6 py-8 max-w-7xl mx-auto">
      <div className="flex items-center justify-between mb-8">
        <div>
          <h1 className="text-2xl font-bold text-white">Merchants</h1>
          <p className="text-slate-400 mt-1 text-sm">
            {merchantList.length} merchants &mdash; {onboardedCount} Stripe
            onboarded
          </p>
        </div>
      </div>

      <div className="bg-slate-900 border border-slate-800 rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="admin-table">
            <thead>
              <tr>
                <th>Merchant</th>
                <th>Email</th>
                <th>Products</th>
                <th>Orders</th>
                <th>Revenue</th>
                <th>Commission</th>
                <th>Stripe Status</th>
                <th>Joined</th>
              </tr>
            </thead>
            <tbody>
              {merchantList.length === 0 ? (
                <tr>
                  <td colSpan={8} className="text-center text-slate-500 py-16">
                    No merchants yet
                  </td>
                </tr>
              ) : (
                merchantList.map((merchant) => (
                  <tr key={merchant.id}>
                    <td>
                      <div className="flex items-center gap-3">
                        <div className="relative w-8 h-8 rounded-full overflow-hidden bg-slate-700 flex-shrink-0">
                          {merchant.avatarUrl ? (
                            <Image
                              src={merchant.avatarUrl}
                              alt={merchant.name}
                              fill
                              className="object-cover"
                              sizes="32px"
                            />
                          ) : (
                            <span className="flex items-center justify-center h-full text-xs font-bold text-slate-400">
                              {merchant.name.charAt(0).toUpperCase()}
                            </span>
                          )}
                        </div>
                        <div>
                          <p className="text-white text-sm font-medium">
                            {merchant.name}
                          </p>
                          <p className="text-slate-500 text-xs">
                            @{merchant.slug}
                          </p>
                        </div>
                      </div>
                    </td>
                    <td className="text-slate-400 text-sm">{merchant.email}</td>
                    <td className="text-slate-300 text-sm text-center">
                      {merchant.productCount}
                    </td>
                    <td className="text-slate-300 text-sm text-center">
                      {merchant.orderCount}
                    </td>
                    <td className="text-slate-300 text-sm">
                      {formatCurrency(merchant.totalRevenueCents)}
                    </td>
                    <td className="text-slate-400 text-sm">
                      {merchant.commissionRate}%
                    </td>
                    <td>
                      <span
                        className={`badge ${
                          merchant.stripeOnboardingComplete
                            ? "badge-success"
                            : "badge-warning"
                        }`}
                      >
                        {merchant.stripeOnboardingComplete
                          ? "Onboarded"
                          : "Pending"}
                      </span>
                    </td>
                    <td className="text-slate-500 text-xs">
                      {formatDate(merchant.createdAt)}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
