import { db } from "@/lib/db";
import { orders, merchants, products, videos } from "@/db/schema";
import { eq, count, sum } from "drizzle-orm";

export const dynamic = "force-dynamic";

async function getStats() {
  const [
    totalOrdersResult,
    revenueResult,
    activeMerchantsResult,
    liveVideosResult,
    paidOrdersResult,
  ] = await Promise.all([
    db.select({ count: count() }).from(orders),
    db
      .select({ total: sum(orders.totalInCents) })
      .from(orders)
      .where(eq(orders.status, "paid")),
    db
      .select({ count: count() })
      .from(merchants)
      .where(eq(merchants.stripeOnboardingComplete, true)),
    db
      .select({ count: count() })
      .from(videos)
      .where(eq(videos.isActive, true)),
    db
      .select({ count: count() })
      .from(orders)
      .where(eq(orders.status, "paid")),
  ]);

  return {
    totalOrders: totalOrdersResult[0]?.count ?? 0,
    totalRevenueCents: Number(revenueResult[0]?.total ?? 0),
    activeMerchants: activeMerchantsResult[0]?.count ?? 0,
    liveVideos: liveVideosResult[0]?.count ?? 0,
    paidOrders: paidOrdersResult[0]?.count ?? 0,
  };
}

async function getRecentOrders() {
  return db
    .select({
      id: orders.id,
      status: orders.status,
      totalInCents: orders.totalInCents,
      currency: orders.currency,
      createdAt: orders.createdAt,
      merchantName: merchants.name,
    })
    .from(orders)
    .innerJoin(merchants, eq(orders.merchantId, merchants.id))
    .orderBy(orders.createdAt)
    .limit(5);
}

function formatCurrency(cents: number): string {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
  }).format(cents / 100);
}

function formatDate(date: Date): string {
  return new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(date);
}

const statusColors: Record<string, string> = {
  pending: "badge-warning",
  paid: "badge-success",
  shipped: "badge-neutral",
  delivered: "badge-success",
  refunded: "badge-error",
};

export default async function AdminDashboardPage() {
  const [stats, recentOrders] = await Promise.all([
    getStats(),
    getRecentOrders(),
  ]);

  const statCards = [
    {
      label: "Total Revenue",
      value: formatCurrency(stats.totalRevenueCents),
      sub: `from ${stats.paidOrders} paid orders`,
      icon: (
        <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
          <path strokeLinecap="round" strokeLinejoin="round" d="M12 6v12m-3-2.818l.879.659c1.171.879 3.07.879 4.242 0 1.172-.879 1.172-2.303 0-3.182C13.536 12.219 12.768 12 12 12c-.725 0-1.45-.22-2.003-.659-1.106-.879-1.106-2.303 0-3.182s2.9-.879 4.006 0l.415.33M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
        </svg>
      ),
      color: "text-emerald-400",
      bg: "bg-emerald-400/10",
    },
    {
      label: "Total Orders",
      value: stats.totalOrders.toLocaleString(),
      sub: "all time",
      icon: (
        <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
          <path strokeLinecap="round" strokeLinejoin="round" d="M2.25 3h1.386c.51 0 .955.343 1.087.835l.383 1.437M7.5 14.25a3 3 0 00-3 3h15.75m-12.75-3h11.218c1.121-2.3 2.1-4.684 2.924-7.138a60.114 60.114 0 00-16.536-1.84M7.5 14.25L5.106 5.272M6 20.25a.75.75 0 11-1.5 0 .75.75 0 011.5 0zm12.75 0a.75.75 0 11-1.5 0 .75.75 0 011.5 0z" />
        </svg>
      ),
      color: "text-blue-400",
      bg: "bg-blue-400/10",
    },
    {
      label: "Active Merchants",
      value: stats.activeMerchants.toLocaleString(),
      sub: "Stripe onboarded",
      icon: (
        <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
          <path strokeLinecap="round" strokeLinejoin="round" d="M13.5 21v-7.5a.75.75 0 01.75-.75h3a.75.75 0 01.75.75V21m-4.5 0H2.36m11.14 0H18m0 0h3.64m-1.39 0V9.349m-16.5 11.65V9.35m0 0a3.001 3.001 0 003.75-.615A2.993 2.993 0 009.75 9.75c.896 0 1.7-.393 2.25-1.016a2.993 2.993 0 002.25 1.016c.896 0 1.7-.393 2.25-1.016a3.001 3.001 0 003.75.614m-16.5 0a3.004 3.004 0 01-.621-4.72L4.318 3.44A1.5 1.5 0 015.378 3h13.243a1.5 1.5 0 011.06.44l1.19 1.189a3 3 0 01-.621 4.72m-13.5 8.65h3.75a.75.75 0 00.75-.75V13.5a.75.75 0 00-.75-.75H6.75a.75.75 0 00-.75.75v3.75c0 .415.336.75.75.75z" />
        </svg>
      ),
      color: "text-violet-400",
      bg: "bg-violet-400/10",
    },
    {
      label: "Live Videos",
      value: stats.liveVideos.toLocaleString(),
      sub: "in the feed",
      icon: (
        <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
          <path strokeLinecap="round" strokeLinejoin="round" d="M15 10l4.553-2.069A1 1 0 0121 8.82v6.36a1 1 0 01-1.447.894L15 14M5 18h8a2 2 0 002-2V8a2 2 0 00-2-2H5a2 2 0 00-2 2v8a2 2 0 002 2z" />
        </svg>
      ),
      color: "text-rose-400",
      bg: "bg-rose-400/10",
    },
  ];

  return (
    <div className="px-6 py-8 max-w-6xl mx-auto">
      <div className="mb-8">
        <h1 className="text-2xl font-bold text-white">Dashboard</h1>
        <p className="text-slate-400 mt-1 text-sm">
          Platform overview and key metrics
        </p>
      </div>

      {/* Stats grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-8">
        {statCards.map((card) => (
          <div
            key={card.label}
            className="bg-slate-900 border border-slate-800 rounded-xl p-5"
          >
            <div className="flex items-center justify-between mb-4">
              <p className="text-slate-400 text-sm font-medium">{card.label}</p>
              <div className={`${card.bg} ${card.color} p-2 rounded-lg`}>
                {card.icon}
              </div>
            </div>
            <p className={`text-2xl font-bold ${card.color}`}>{card.value}</p>
            <p className="text-slate-500 text-xs mt-1">{card.sub}</p>
          </div>
        ))}
      </div>

      {/* Recent orders */}
      <div className="bg-slate-900 border border-slate-800 rounded-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-800">
          <h2 className="text-white font-semibold">Recent Orders</h2>
        </div>
        <div className="overflow-x-auto">
          <table className="admin-table">
            <thead>
              <tr>
                <th>Order ID</th>
                <th>Merchant</th>
                <th>Status</th>
                <th>Total</th>
                <th>Date</th>
              </tr>
            </thead>
            <tbody>
              {recentOrders.length === 0 ? (
                <tr>
                  <td colSpan={5} className="text-center text-slate-500 py-12">
                    No orders yet
                  </td>
                </tr>
              ) : (
                recentOrders.map((order) => (
                  <tr key={order.id}>
                    <td className="font-mono text-slate-300 text-xs">
                      {order.id.slice(0, 8)}…
                    </td>
                    <td className="text-slate-300">{order.merchantName}</td>
                    <td>
                      <span
                        className={`badge ${statusColors[order.status] ?? "badge-neutral"}`}
                      >
                        {order.status}
                      </span>
                    </td>
                    <td className="text-slate-300">
                      {formatCurrency(order.totalInCents)}
                    </td>
                    <td className="text-slate-400 text-xs">
                      {formatDate(order.createdAt)}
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
