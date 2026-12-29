import { prisma } from "@/lib/prisma";
import {
  DEFAULT_SHIPPING_CONFIG,
  ShippingConfigData,
  ShippingZone,
  LatLng,
  classifyPeruZone,
  getDistrictCenterCoords,
  isWithinLimaCallaoBounds,
  haversineKm,
  estimateUrbanDistanceKm,
  calculateDeliveryQuote,
  roundCurrency,
} from "@/lib/shipping";

// Caché corta en memoria para evitar llamadas repetidas a OSRM para las mismas coordenadas
const routeDistanceCache = new Map<string, { km: number; expiresAt: number }>();
const ROUTE_CACHE_TTL_MS = 1000 * 60 * 15; // 15 minutos

export async function getShippingConfig(): Promise<ShippingConfigData> {
  try {
    const row = await prisma.shippingConfig.findUnique({
      where: { id: "default" },
    });

    if (!row) {
      return DEFAULT_SHIPPING_CONFIG;
    }

    return {
      originName: row.originName,
      originLat: row.originLat,
      originLng: row.originLng,
      baseFare: row.baseFare,
      perKmRate: row.perKmRate,
      pickupSurcharge: row.pickupSurcharge,
      trafficBufferPct: row.trafficBufferPct,
      profitMargin: row.profitMargin,
      minLimaFee: row.minLimaFee,
      maxDeliveryKm: row.maxDeliveryKm,
      limaProvincesFee: row.limaProvincesFee,
      provincesFee: row.provincesFee,
    };
  } catch (error) {
    console.error("Error leyendo ShippingConfig, usando valores por defecto:", error);
    return DEFAULT_SHIPPING_CONFIG;
  }
}

/**
 * Obtiene la distancia real por calles/avenidas usando OSRM (gratuito),
 * con caché en memoria y fallback automático a distancia urbana Haversine.
 */
export async function getDrivingDistanceKm(
  origin: LatLng,
  dest: LatLng
): Promise<{ distanceKm: number; routingSource: "osrm" | "estimated" }> {
  const straightKm = haversineKm(origin, dest);
  if (straightKm < 0.05) {
    return { distanceKm: 0.5, routingSource: "estimated" };
  }

  const cacheKey = `${origin.lat.toFixed(4)},${origin.lng.toFixed(4)}->${dest.lat.toFixed(4)},${dest.lng.toFixed(4)}`;
  const cached = routeDistanceCache.get(cacheKey);
  if (cached && cached.expiresAt > Date.now()) {
    return { distanceKm: cached.km, routingSource: "osrm" };
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 3200);

  try {
    const url = `https://router.project-osrm.org/route/v1/driving/${origin.lng},${origin.lat};${dest.lng},${dest.lat}?overview=false`;
    const res = await fetch(url, {
      signal: controller.signal,
      headers: { "User-Agent": "AuraTech-Peru/1.0" },
      cache: "no-store",
    });

    if (res.ok) {
      const json = (await res.json()) as {
        code?: string;
        routes?: Array<{ distance?: number }>;
      };
      const meters = json.routes?.[0]?.distance;
      if (json.code === "Ok" && typeof meters === "number" && meters > 0) {
        const routeKm = Math.max(straightKm, Math.round((meters / 1000) * 10) / 10);
        routeDistanceCache.set(cacheKey, {
          km: routeKm,
          expiresAt: Date.now() + ROUTE_CACHE_TTL_MS,
        });
        // Limpiar caché si crece demasiado
        if (routeDistanceCache.size > 500) {
          const firstKey = routeDistanceCache.keys().next().value;
          if (firstKey) routeDistanceCache.delete(firstKey);
        }
        return { distanceKm: routeKm, routingSource: "osrm" };
      }
    }
  } catch {
    // Fallback silencioso a estimación urbana
  } finally {
    clearTimeout(timeout);
  }

  return {
    distanceKm: estimateUrbanDistanceKm(origin, dest),
    routingSource: "estimated",
  };
}

export interface ServerShippingQuoteResult {
  zone: ShippingZone;
  shippingCost: number;
  label: string;
  distanceKm: number | null;
  lat: number | null;
  lng: number | null;
  coordSource: "pin" | "district" | "none";
  routingSource?: "osrm" | "estimated";
  exceedsMotorizedRadius: boolean;
  estimatedDeliveryCost: number | null;
  estimatedDeliveryProfit: number | null;
}

export async function calculateServerShippingQuote(params: {
  deliveryType: "domicilio" | "tienda";
  department?: string | null;
  province?: string | null;
  district?: string | null;
  lat?: number | null;
  lng?: number | null;
  config?: ShippingConfigData;
}): Promise<ServerShippingQuoteResult> {
  if (params.deliveryType === "tienda") {
    return {
      zone: "tienda",
      shippingCost: 0,
      label: "Recojo en Tienda",
      distanceKm: null,
      lat: null,
      lng: null,
      coordSource: "none",
      exceedsMotorizedRadius: false,
      estimatedDeliveryCost: 0,
      estimatedDeliveryProfit: 0,
    };
  }

  const config = params.config ?? (await getShippingConfig());
  const zone = classifyPeruZone(params.department, params.province);

  if (zone === "lima_provincia") {
    const fee = Math.ceil(config.limaProvincesFee);
    return {
      zone: "lima_provincia",
      shippingCost: fee,
      label: "Envío Lima Provincias (Agencia Shalom / Olva)",
      distanceKm: null,
      lat: null,
      lng: null,
      coordSource: "none",
      exceedsMotorizedRadius: false,
      estimatedDeliveryCost: roundCurrency(Math.max(0, fee - config.profitMargin)),
      estimatedDeliveryProfit: roundCurrency(config.profitMargin),
    };
  }

  if (zone === "provincia") {
    const fee = Math.ceil(config.provincesFee);
    return {
      zone: "provincia",
      shippingCost: fee,
      label: "Envío a Provincia (Agencia Shalom / Olva)",
      distanceKm: null,
      lat: null,
      lng: null,
      coordSource: "none",
      exceedsMotorizedRadius: false,
      estimatedDeliveryCost: roundCurrency(Math.max(0, fee - config.profitMargin)),
      estimatedDeliveryProfit: roundCurrency(config.profitMargin),
    };
  }

  // Lima Metropolitana y Callao: cálculo por coordenadas reales o centroide del distrito
  let targetCoords: LatLng | null = null;
  let coordSource: "pin" | "district" | "none" = "none";

  if (
    typeof params.lat === "number" &&
    typeof params.lng === "number" &&
    isWithinLimaCallaoBounds(params.lat, params.lng)
  ) {
    targetCoords = { lat: params.lat, lng: params.lng };
    coordSource = "pin";
  } else {
    const districtCoords = getDistrictCenterCoords(params.district);
    if (districtCoords) {
      targetCoords = districtCoords;
      coordSource = "district";
    }
  }

  if (!targetCoords) {
    const minFee = Math.ceil(config.minLimaFee);
    return {
      zone: "lima_metro",
      shippingCost: minFee,
      label: "Delivery Lima Metropolitana (selecciona tu distrito)",
      distanceKm: null,
      lat: null,
      lng: null,
      coordSource: "none",
      exceedsMotorizedRadius: false,
      estimatedDeliveryCost: roundCurrency(Math.max(0, minFee - config.profitMargin)),
      estimatedDeliveryProfit: roundCurrency(config.profitMargin),
    };
  }

  const origin: LatLng = { lat: config.originLat, lng: config.originLng };
  const { distanceKm, routingSource } = await getDrivingDistanceKm(origin, targetCoords);
  const breakdown = calculateDeliveryQuote(distanceKm, config);

  return {
    zone: "lima_metro",
    shippingCost: breakdown.shippingCost,
    label: breakdown.exceedsMotorizedRadius
      ? `Envío Zona Extendida / Agencia (${breakdown.distanceKm} km)`
      : `Delivery Express (${breakdown.distanceKm} km)`,
    distanceKm: breakdown.distanceKm,
    lat: targetCoords.lat,
    lng: targetCoords.lng,
    coordSource,
    routingSource,
    exceedsMotorizedRadius: breakdown.exceedsMotorizedRadius,
    estimatedDeliveryCost: breakdown.estimatedDriverCost,
    estimatedDeliveryProfit: breakdown.estimatedProfit,
  };
}
