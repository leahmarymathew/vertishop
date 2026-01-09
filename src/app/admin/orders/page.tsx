import { db } from "@/lib/db";
import { orders, merchants } from "@/db/schema";
import { eq, and, desc } from "drizzle-orm";
import type { OrderStatus } from "@/db/schema";

export const dynamic = "force-dynamic";

interface OrdersPageProps {
  searchParams: Promise<{ status?: string }>;
}

async function getOrders(statusFilter?: string) {
  const conditions = [];

  const validStatuses: OrderStatus[] = [
    "pending",
    "paid",
    "shipped",
    "delivered",
    "refunded",
  ];

  if (
    statusFilter &&
    validStatuses.includes(statusFilter as OrderStatus)
  ) {
    conditions.push(eq(orders.status, statusFilter as OrderStatus));
  }

  const rows = await db
    .select({
      id: orders.id,
      customerId: orders.customerId,
      status: orders.status,
      totalInCents: orders.totalInCents,
      platformFeeInCents: orders.platformFeeInCents,
      sellerPayoutInCents: orders.sellerPayoutInCents,
      currency: orders.currency,
      stripePaymentIntentId: orders.stripePaymentIntentId,
      createdAt: orders.createdAt,
      merchantName: merchants.name,
      merchantSlug: merchants.slug,
    })
    .from(orders)
    .innerJoin(merchants, eq(orders.merchantId, merchants.id))
    .where(conditions.length > 0 ? and(...conditions) : undefined)
    .orderBy(desc(orders.createdAt))
    .limit(100);

  return rows;
}

function formatCurrency(cents: number): string {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    minimumFractionDigits: 2,
  }).format(cents / 100);
}

function formatDate(date: Date): string {
  return new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(date);
}

const statusBadge: Record<OrderStatus, string> = {
  pending: "badge-warning",
  paid: "badge-success",
  shipped: "badge-neutral",
  delivered: "badge-success",
  refunded: "badge-error",
};

const ALL_STATUSES: OrderStatus[] = [
  "pending",
  "paid",
  "shipped",
  "delivered",
  "refunded",
];

export default async function AdminOrdersPage({
  searchParams,
}: OrdersPageProps) {
  const params = await searchParams;
  const statusFilter = params.status;
  const orderList = await getOrders(statusFilter);

  return (
    <div className="px-6 py-8 max-w-7xl mx-auto">
      <div className="mb-8">
        <h1 className="text-2xl font-bold text-white">Orders</h1>
        <p className="text-slate-400 mt-1 text-sm">
          {orderList.length} order{orderList.length !== 1 ? "s" : ""}
          {statusFilter ? ` with status "${statusFilter}"` : ""}
        </p>
      </div>

      {/* Status filter tabs */}
      <div className="flex items-center gap-2 mb-6 overflow-x-auto pb-1">
        <a
          href="/admin/orders"
          className={`px-3 py-1.5 rounded-full text-sm font-medium whitespace-nowrap transition-colors ${
            !statusFilter
              ? "bg-brand-600 text-white"
              : "text-slate-400 hover:text-white bg-slate-800"
          }`}
        >
          All
        </a>
        {ALL_STATUSES.map((s) => (
          <a
            key={s}
            href={`/admin/orders?status=${s}`}
            className={`px-3 py-1.5 rounded-full text-sm font-medium whitespace-nowrap transition-colors capitalize ${
              statusFilter === s
                ? "bg-brand-600 text-white"
                : "text-slate-400 hover:text-white bg-slate-800"
            }`}
          >
            {s}
          </a>
        ))}
      </div>

      <div className="bg-slate-900 border border-slate-800 rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="admin-table">
            <thead>
              <tr>
                <th>Order ID</th>
                <th>Customer</th>
                <th>Merchant</th>
                <th>Status</th>
                <th>Total</th>
                <th>Platform Fee</th>
                <th>Seller Payout</th>
                <th>Date</th>
              </tr>
            </thead>
            <tbody>
              {orderList.length === 0 ? (
                <tr>
                  <td colSpan={8} className="text-center text-slate-500 py-16">
                    No orders
                    {statusFilter ? ` with status "${statusFilter}"` : ""} found
                  </td>
                </tr>
              ) : (
                orderList.map((order) => (
                  <tr key={order.id}>
                    <td>
                      <div>
                        <p className="font-mono text-slate-300 text-xs">
                          {order.id.slice(0, 8)}…
                        </p>
                        {order.stripePaymentIntentId && (
                          <p className="font-mono text-slate-600 text-xs mt-0.5">
                            pi_{order.stripePaymentIntentId.slice(-8)}
                          </p>
                        )}
                      </div>
                    </td>
                    <td className="font-mono text-slate-400 text-xs">
                      {order.customerId.slice(0, 12)}…
                    </td>
                    <td>
                      <span className="text-slate-300 text-sm">
                        @{order.merchantSlug}
                      </span>
                    </td>
                    <td>
                      <span
                        className={`badge ${statusBadge[order.status as OrderStatus] ?? "badge-neutral"}`}
                      >
                        {order.status}
                      </span>
                    </td>
                    <td className="text-slate-300 text-sm font-medium">
                      {formatCurrency(order.totalInCents)}
                    </td>
                    <td className="text-slate-400 text-sm">
                      {formatCurrency(order.platformFeeInCents)}
                    </td>
                    <td className="text-emerald-400 text-sm">
                      {formatCurrency(order.sellerPayoutInCents)}
                    </td>
                    <td className="text-slate-500 text-xs whitespace-nowrap">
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
