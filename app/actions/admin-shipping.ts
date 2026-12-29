"use server";

import { prisma } from "@/lib/prisma";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/authOptions";
import { revalidatePath } from "next/cache";
import { getShippingConfig } from "@/lib/shipping-server";
import { ShippingConfigData, isWithinLimaCallaoBounds, roundCurrency } from "@/lib/shipping";

async function requireAdminSession() {
  const session = await getServerSession(authOptions);
  const user = session?.user as { role?: string; id?: string } | undefined;
  if (!user || user.role !== "ADMIN") return null;
  return user;
}

export async function getAdminShippingConfig(): Promise<ShippingConfigData> {
  const admin = await requireAdminSession();
  if (!admin) throw new Error("No autorizado");
  return getShippingConfig();
}

export async function updateAdminShippingConfig(data: ShippingConfigData) {
  try {
    const admin = await requireAdminSession();
    if (!admin) {
      return { success: false, error: "No autorizado" };
    }

    const originName = (data.originName || "").trim();
    if (!originName) {
      return { success: false, error: "Ingresa un nombre para tu punto de origen" };
    }

    if (!isWithinLimaCallaoBounds(data.originLat, data.originLng)) {
      return {
        success: false,
        error: "El punto de origen debe estar ubicado dentro de Lima Metropolitana o Callao",
      };
    }

    const numericFields: Array<[string, number, number, number]> = [
      ["Tarifa base", data.baseFare, 0, 100],
      ["Precio por km", data.perKmRate, 0.1, 20],
      ["Recojo en proveedor", data.pickupSurcharge, 0, 50],
      ["Colchón de tráfico (%)", data.trafficBufferPct, 0, 100],
      ["Ganancia por delivery", data.profitMargin, 0, 100],
      ["Tarifa mínima Lima/Callao", data.minLimaFee, 0, 150],
      ["Radio máximo motorizado (km)", data.maxDeliveryKm, 5, 120],
      ["Tarifa Lima Provincias", data.limaProvincesFee, 0, 200],
      ["Tarifa Provincias (Shalom/Olva)", data.provincesFee, 0, 200],
    ];

    for (const [label, value, min, max] of numericFields) {
      if (!Number.isFinite(value) || value < min || value > max) {
        return {
          success: false,
          error: `${label} debe estar entre ${min} y ${max}`,
        };
      }
    }

    const cleanData: ShippingConfigData = {
      originName,
      originLat: Math.round(data.originLat * 100000) / 100000,
      originLng: Math.round(data.originLng * 100000) / 100000,
      baseFare: roundCurrency(data.baseFare),
      perKmRate: roundCurrency(data.perKmRate),
      pickupSurcharge: roundCurrency(data.pickupSurcharge),
      trafficBufferPct: roundCurrency(data.trafficBufferPct),
      profitMargin: roundCurrency(data.profitMargin),
      minLimaFee: roundCurrency(data.minLimaFee),
      maxDeliveryKm: roundCurrency(data.maxDeliveryKm),
      limaProvincesFee: roundCurrency(data.limaProvincesFee),
      provincesFee: roundCurrency(data.provincesFee),
    };

    await prisma.shippingConfig.upsert({
      where: { id: "default" },
      update: cleanData,
      create: {
        id: "default",
        ...cleanData,
      },
    });

    revalidatePath("/admin/envios");
    revalidatePath("/checkout");
    revalidatePath("/carrito");

    return { success: true, config: cleanData };
  } catch (error) {
    console.error("Error actualizando ShippingConfig:", error);
    return { success: false, error: "No se pudo guardar la configuración de envíos" };
  }
}
