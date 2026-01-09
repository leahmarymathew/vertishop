import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { products, variants, merchants } from "@/db/schema";
import { eq, and, desc, lt, isNull } from "drizzle-orm";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";

export const runtime = "nodejs";

const createProductSchema = z.object({
  merchantId: z.string().uuid("merchantId must be a valid UUID"),
  title: z.string().min(1).max(200),
  description: z.string().max(2000).optional(),
  videoUrl: z.string().url("videoUrl must be a valid URL"),
  thumbnailUrl: z.string().url().optional(),
  category: z.string().max(100).optional(),
  tags: z.array(z.string().max(50)).max(10).optional(),
  isPublished: z.boolean().optional().default(false),
  variants: z
    .array(
      z.object({
        sku: z.string().min(1).max(100),
        label: z.string().min(1).max(200),
        priceInCents: z.number().int().positive(),
        compareAtPriceInCents: z.number().int().positive().optional(),
        inventoryCount: z.number().int().min(0).optional().default(0),
        attributes: z.record(z.string()).optional(),
      })
    )
    .min(1, "At least one variant is required"),
});

export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const merchantId = searchParams.get("merchantId");
  const category = searchParams.get("category");
  const published = searchParams.get("published");
  const cursor = searchParams.get("cursor");
  const limit = Math.min(
    parseInt(searchParams.get("limit") ?? "20", 10),
    100
  );

  try {
    const conditions = [];

    if (merchantId) {
      conditions.push(eq(products.merchantId, merchantId));
    }
    if (category) {
      conditions.push(eq(products.category, category));
    }
    if (published === "true") {
      conditions.push(eq(products.isPublished, true));
    } else if (published === "false") {
      conditions.push(eq(products.isPublished, false));
    }
    if (cursor) {
      const cursorRow = await db
        .select({ createdAt: products.createdAt })
        .from(products)
        .where(eq(products.id, cursor))
        .limit(1);
      if (cursorRow.length > 0) {
        conditions.push(lt(products.createdAt, cursorRow[0].createdAt));
      }
    }

    const rows = await db
      .select({
        id: products.id,
        merchantId: products.merchantId,
        title: products.title,
        description: products.description,
        videoUrl: products.videoUrl,
        thumbnailUrl: products.thumbnailUrl,
        category: products.category,
        tags: products.tags,
        isPublished: products.isPublished,
        viewCount: products.viewCount,
        likeCount: products.likeCount,
        createdAt: products.createdAt,
        merchantName: merchants.name,
        merchantSlug: merchants.slug,
      })
      .from(products)
      .innerJoin(merchants, eq(products.merchantId, merchants.id))
      .where(conditions.length > 0 ? and(...conditions) : isNull(null))
      .orderBy(desc(products.createdAt))
      .limit(limit + 1);

    const hasMore = rows.length > limit;
    const pageRows = hasMore ? rows.slice(0, limit) : rows;
    const nextCursor = hasMore ? pageRows[pageRows.length - 1].id : null;

    return NextResponse.json({ products: pageRows, nextCursor, hasMore });
  } catch (err) {
    console.error("[GET /api/products] Error:", err);
    return NextResponse.json(
      { error: "Failed to fetch products" },
      { status: 500 }
    );
  }
}

export async function POST(request: NextRequest) {
  const supabase = await createClient();
  const {
    data: { session },
  } = await supabase.auth.getSession();

  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  // Check admin role via app_metadata
  const isAdmin = session.user.app_metadata?.role === "admin";
  if (!isAdmin) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const parsed = createProductSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Validation failed", details: parsed.error.flatten() },
      { status: 422 }
    );
  }

  const data = parsed.data;

  try {
    const [product] = await db
      .insert(products)
      .values({
        merchantId: data.merchantId,
        title: data.title,
        description: data.description,
        videoUrl: data.videoUrl,
        thumbnailUrl: data.thumbnailUrl,
        category: data.category,
        tags: data.tags,
        isPublished: data.isPublished,
      })
      .returning();

    const insertedVariants = await db
      .insert(variants)
      .values(
        data.variants.map((v) => ({
          productId: product.id,
          sku: v.sku,
          label: v.label,
          priceInCents: v.priceInCents,
          compareAtPriceInCents: v.compareAtPriceInCents,
          inventoryCount: v.inventoryCount,
          attributes: v.attributes,
        }))
      )
      .returning();

    return NextResponse.json(
      { product, variants: insertedVariants },
      { status: 201 }
    );
  } catch (err) {
    console.error("[POST /api/products] Error:", err);
    return NextResponse.json(
      { error: "Failed to create product" },
      { status: 500 }
    );
  }
}
