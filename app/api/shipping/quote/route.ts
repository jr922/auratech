import { NextResponse } from "next/server";
import { calculateServerShippingQuote } from "@/lib/shipping-server";

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as {
      deliveryType?: "domicilio" | "tienda";
      department?: string;
      province?: string;
      district?: string;
      lat?: number | null;
      lng?: number | null;
    };

    const quote = await calculateServerShippingQuote({
      deliveryType: body.deliveryType === "tienda" ? "tienda" : "domicilio",
      department: body.department,
      province: body.province,
      district: body.district,
      lat: typeof body.lat === "number" ? body.lat : null,
      lng: typeof body.lng === "number" ? body.lng : null,
    });

    // No exponemos el costo interno del motorizado ni el margen de ganancia al cliente público
    return NextResponse.json({
      zone: quote.zone,
      shippingCost: quote.shippingCost,
      label: quote.label,
      distanceKm: quote.distanceKm,
      lat: quote.lat,
      lng: quote.lng,
      coordSource: quote.coordSource,
      exceedsMotorizedRadius: quote.exceedsMotorizedRadius,
    });
  } catch (error) {
    console.error("Error en POST /api/shipping/quote:", error);
    return NextResponse.json(
      { error: "No se pudo calcular el envío en este momento" },
      { status: 500 }
    );
  }
}
