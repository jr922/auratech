"use server";

import { prisma } from "@/lib/prisma";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/authOptions";
import { revalidatePath } from "next/cache";
import { MAIN_WAREHOUSE_ID } from "@/lib/constants";

async function requireAdminSession() {
  const session = await getServerSession(authOptions);
  const user = session?.user as { role?: string; id?: string } | undefined;
  if (!user || user.role !== "ADMIN") {
    return null;
  }
  return user;
}

function roundCurrency(value: number): number {
  return Math.round(value * 100) / 100;
}

function revalidateProductPaths(product?: { id: string; slug: string }) {
  revalidatePath("/admin/productos");
  revalidatePath("/tienda");
  revalidatePath("/");
  if (product) {
    revalidatePath(`/producto/${product.id}`);
    revalidatePath(`/producto/${product.slug}`);
  } else {
    revalidatePath("/producto/[id]", "page");
  }
}

export async function getAdminProducts() {
  try {
    const admin = await requireAdminSession();
    if (!admin) {
      throw new Error("No autorizado");
    }

    const products = await prisma.product.findMany({
      where: { deletedAt: null },
      orderBy: { createdAt: "desc" },
      include: {
        category: { select: { id: true, name: true } },
        brand: { select: { id: true, name: true } },
      },
    });

    return products;
  } catch (error) {
    console.error("Error fetching admin products:", error);
    return [];
  }
}

export async function updateProductStock(productId: string, newStock: number) {
  try {
    const admin = await requireAdminSession();
    if (!admin) {
      return { success: false, error: "No autorizado" };
    }

    if (!Number.isInteger(newStock) || newStock < 0) {
      return { success: false, error: "El stock debe ser un número entero mayor o igual a 0" };
    }

    const updated = await prisma.$transaction(async (tx) => {
      const product = await tx.product.findUnique({ where: { id: productId } });
      if (!product) throw new Error("Producto no encontrado");

      const stockDiff = newStock - product.stock;

      if (stockDiff !== 0) {
        await tx.product.update({
          where: { id: productId },
          data: { stock: newStock },
        });

        const warehouseStock = await tx.warehouseStock.findFirst({
          where: { productId, warehouseId: MAIN_WAREHOUSE_ID, variantId: null },
        });
        if (warehouseStock) {
          await tx.warehouseStock.update({
            where: { id: warehouseStock.id },
            data: { quantity: newStock },
          });
        }

        await tx.inventoryLog.create({
          data: {
            productId,
            warehouseId: MAIN_WAREHOUSE_ID,
            reason: "ADJUSTMENT",
            quantity: stockDiff,
            notes: `Ajuste manual de stock por Administrador`,
            createdBy: admin.id,
          },
        });
      }

      return { id: product.id, slug: product.slug };
    });

    revalidateProductPaths(updated);
    return { success: true };
  } catch (error) {
    console.error("Error updating product stock:", error);
    return { success: false, error: "No se pudo actualizar el stock" };
  }
}

export async function updateProductPricing(
  productId: string,
  price: number,
  originalPrice: number | null
) {
  try {
    const admin = await requireAdminSession();
    if (!admin) {
      return { success: false, error: "No autorizado" };
    }

    if (!Number.isFinite(price) || price <= 0) {
      return { success: false, error: "El precio de venta debe ser mayor a 0" };
    }

    const cleanPrice = roundCurrency(price);
    let cleanOriginalPrice: number | null = null;

    if (originalPrice !== null) {
      if (!Number.isFinite(originalPrice) || originalPrice <= 0) {
        return { success: false, error: "El precio regular (antes) debe ser mayor a 0" };
      }
      cleanOriginalPrice = roundCurrency(originalPrice);
      if (cleanOriginalPrice <= cleanPrice) {
        return {
          success: false,
          error: "El precio regular (antes) debe ser mayor al precio de venta para aplicar descuento",
        };
      }
    }

    const updated = await prisma.product.update({
      where: { id: productId },
      data: {
        price: cleanPrice,
        originalPrice: cleanOriginalPrice,
      },
      select: {
        id: true,
        slug: true,
        price: true,
        originalPrice: true,
      },
    });

    revalidateProductPaths(updated);
    return {
      success: true,
      price: updated.price,
      originalPrice: updated.originalPrice,
    };
  } catch (error) {
    console.error("Error updating product pricing:", error);
    return { success: false, error: "No se pudo actualizar el precio y descuento" };
  }
}

export async function updateProductPrice(productId: string, newPrice: number) {
  const existing = await prisma.product.findUnique({
    where: { id: productId },
    select: { originalPrice: true },
  });
  const keepOriginal =
    existing?.originalPrice != null && existing.originalPrice > newPrice
      ? existing.originalPrice
      : null;
  return updateProductPricing(productId, newPrice, keepOriginal);
}

export type BulkDiscountInput =
  | {
      mode: "apply_percentage";
      productIds: string[];
      percentage: number;
      base: "regular" | "current";
    }
  | {
      mode: "remove_keep_sale";
      productIds: string[];
    }
  | {
      mode: "remove_restore_regular";
      productIds: string[];
    };

export async function bulkUpdateProductDiscounts(input: BulkDiscountInput) {
  try {
    const admin = await requireAdminSession();
    if (!admin) {
      return { success: false, error: "No autorizado" };
    }

    const uniqueIds = Array.from(new Set(input.productIds)).filter(Boolean);
    if (uniqueIds.length === 0) {
      return { success: false, error: "Selecciona al menos un producto" };
    }

    if (input.mode === "apply_percentage") {
      if (!Number.isFinite(input.percentage) || input.percentage <= 0 || input.percentage > 95) {
        return {
          success: false,
          error: "El porcentaje de descuento debe estar entre 1% y 95%",
        };
      }
    }

    const products = await prisma.product.findMany({
      where: { id: { in: uniqueIds }, deletedAt: null },
      select: { id: true, price: true, originalPrice: true },
    });

    if (products.length === 0) {
      return { success: false, error: "No se encontraron productos válidos" };
    }

    const updates: Array<{ id: string; price: number; originalPrice: number | null }> = [];

    for (const product of products) {
      if (input.mode === "apply_percentage") {
        const hasValidOriginal =
          product.originalPrice !== null && product.originalPrice > product.price;
        const basePrice =
          input.base === "regular" && hasValidOriginal
            ? product.originalPrice!
            : product.price;

        const nextOriginal = roundCurrency(basePrice);
        const nextPrice = roundCurrency(basePrice * (1 - input.percentage / 100));

        if (nextPrice > 0 && nextOriginal > nextPrice) {
          updates.push({
            id: product.id,
            price: nextPrice,
            originalPrice: nextOriginal,
          });
        }
      } else if (input.mode === "remove_keep_sale") {
        updates.push({
          id: product.id,
          price: product.price,
          originalPrice: null,
        });
      } else if (input.mode === "remove_restore_regular") {
        const hasValidOriginal =
          product.originalPrice !== null && product.originalPrice > product.price;
        updates.push({
          id: product.id,
          price: hasValidOriginal ? roundCurrency(product.originalPrice!) : product.price,
          originalPrice: null,
        });
      }
    }

    if (input.mode === "remove_keep_sale") {
      await prisma.product.updateMany({
        where: { id: { in: updates.map((u) => u.id) }, deletedAt: null },
        data: { originalPrice: null },
      });
    } else {
      const CHUNK_SIZE = 50;
      for (let i = 0; i < updates.length; i += CHUNK_SIZE) {
        const chunk = updates.slice(i, i + CHUNK_SIZE);
        await prisma.$transaction(
          chunk.map((u) =>
            prisma.product.update({
              where: { id: u.id },
              data: { price: u.price, originalPrice: u.originalPrice },
            })
          )
        );
      }
    }

    revalidateProductPaths();
    return { success: true, updated: updates };
  } catch (error) {
    console.error("Error applying bulk discounts:", error);
    return { success: false, error: "No se pudo actualizar los descuentos masivamente" };
  }
}
