export type ShippingZone = "tienda" | "lima_metro" | "lima_provincia" | "provincia";

export interface ShippingConfigData {
  originName: string;
  originLat: number;
  originLng: number;
  baseFare: number;
  perKmRate: number;
  pickupSurcharge: number;
  trafficBufferPct: number;
  profitMargin: number;
  minLimaFee: number;
  maxDeliveryKm: number;
  limaProvincesFee: number;
  provincesFee: number;
}

export const DEFAULT_SHIPPING_CONFIG: ShippingConfigData = {
  originName: "Centro de Lima (Wilson)",
  originLat: -12.0553,
  originLng: -77.037,
  baseFare: 5.5,
  perKmRate: 1.2,
  pickupSurcharge: 3.0,
  trafficBufferPct: 15,
  profitMargin: 5.0,
  minLimaFee: 16.0,
  maxDeliveryKm: 60.0,
  limaProvincesFee: 25.0,
  provincesFee: 30.0,
};

export const URBAN_ROUTE_FACTOR = 1.32;

export function normalizeLocationKey(value: string | null | undefined): string {
  if (!value) return "";
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim()
    .replace(/\s+/g, " ");
}

export function roundCurrency(value: number): number {
  return Math.round(value * 100) / 100;
}

/**
 * Clasifica un destino peruano en su zona logística real.
 * Corrige el bug donde todo el departamento de Lima (Cañete, Huaral, Barranca, etc.)
 * se cobraba como Lima Metropolitana.
 */
export function classifyPeruZone(
  department?: string | null,
  province?: string | null
): Exclude<ShippingZone, "tienda"> {
  const dept = normalizeLocationKey(department);
  const prov = normalizeLocationKey(province);

  if (dept === "callao") {
    return "lima_metro";
  }

  if (dept === "lima") {
    if (!prov || prov === "lima") {
      return "lima_metro";
    }
    return "lima_provincia";
  }

  return "provincia";
}

export interface LatLng {
  lat: number;
  lng: number;
}

/**
 * Coordenadas centrales de los 43 distritos de Lima Metropolitana y 7 del Callao.
 * Sirven como punto inicial automático al elegir distrito y como respaldo seguro.
 */
export const LIMA_CALLAO_DISTRICT_COORDS: Record<string, LatLng> = {
  // Lima Metropolitana (43 distritos)
  lima: { lat: -12.0464, lng: -77.0428 },
  ancon: { lat: -11.7731, lng: -77.1764 },
  ate: { lat: -12.0265, lng: -76.9187 },
  barranco: { lat: -12.149, lng: -77.0218 },
  brena: { lat: -12.0575, lng: -77.0533 },
  carabayllo: { lat: -11.8866, lng: -77.0339 },
  chaclacayo: { lat: -11.976, lng: -76.7686 },
  chorrillos: { lat: -12.1769, lng: -77.0156 },
  cieneguilla: { lat: -12.1128, lng: -76.8147 },
  comas: { lat: -11.9383, lng: -77.0493 },
  "el agustino": { lat: -12.0453, lng: -77.0014 },
  independencia: { lat: -11.9904, lng: -77.0544 },
  "jesus maria": { lat: -12.075, lng: -77.0472 },
  "la molina": { lat: -12.0789, lng: -76.9422 },
  "la victoria": { lat: -12.0653, lng: -77.0175 },
  lince: { lat: -12.0836, lng: -77.0358 },
  "los olivos": { lat: -11.9756, lng: -77.0717 },
  lurigancho: { lat: -11.9436, lng: -76.6975 },
  lurin: { lat: -12.2739, lng: -76.8689 },
  "magdalena del mar": { lat: -12.0908, lng: -77.0706 },
  "pueblo libre": { lat: -12.0778, lng: -77.0631 },
  miraflores: { lat: -12.1191, lng: -77.029 },
  pachacamac: { lat: -12.2261, lng: -76.8597 },
  pucusana: { lat: -12.4808, lng: -76.7981 },
  "puente piedra": { lat: -11.8669, lng: -77.0769 },
  "punta hermosa": { lat: -12.3333, lng: -76.8242 },
  "punta negra": { lat: -12.3653, lng: -76.7958 },
  rimac: { lat: -12.0275, lng: -77.0342 },
  "san bartolo": { lat: -12.3883, lng: -76.7794 },
  "san borja": { lat: -12.0931, lng: -77.0028 },
  "san isidro": { lat: -12.0978, lng: -77.0365 },
  "san juan de lurigancho": { lat: -11.9883, lng: -77.0044 },
  "san juan de miraflores": { lat: -12.1592, lng: -76.9708 },
  "san luis": { lat: -12.0761, lng: -76.9964 },
  "san martin de porres": { lat: -12.0053, lng: -77.0811 },
  "san miguel": { lat: -12.0767, lng: -77.0886 },
  "santa anita": { lat: -12.0442, lng: -76.9703 },
  "santa maria del mar": { lat: -12.4036, lng: -76.7736 },
  "santa rosa": { lat: -11.7972, lng: -77.1753 },
  "santiago de surco": { lat: -12.1389, lng: -76.9906 },
  surquillo: { lat: -12.1128, lng: -77.0119 },
  "villa el salvador": { lat: -12.2128, lng: -76.9394 },
  "villa maria del triunfo": { lat: -12.1628, lng: -76.9433 },

  // Provincia Constitucional del Callao (7 distritos)
  callao: { lat: -12.0566, lng: -77.1181 },
  bellavista: { lat: -12.0628, lng: -77.11 },
  "carmen de la legua reynoso": { lat: -12.0439, lng: -77.0947 },
  "la perla": { lat: -12.0672, lng: -77.1086 },
  "la punta": { lat: -12.0714, lng: -77.1628 },
  ventanilla: { lat: -11.8764, lng: -77.1275 },
  "mi peru": { lat: -11.8558, lng: -77.1225 },
};

export function getDistrictCenterCoords(district?: string | null): LatLng | null {
  const key = normalizeLocationKey(district);
  if (!key) return null;
  return LIMA_CALLAO_DISTRICT_COORDS[key] ?? null;
}

/**
 * Valida que unas coordenadas estén dentro de Lima Metropolitana / Callao.
 */
export function isWithinLimaCallaoBounds(lat: number, lng: number): boolean {
  return (
    Number.isFinite(lat) &&
    Number.isFinite(lng) &&
    lat >= -12.56 &&
    lat <= -11.7 &&
    lng >= -77.24 &&
    lng <= -76.62
  );
}

/**
 * Distancia geodésica en línea recta (Haversine) en kilómetros.
 */
export function haversineKm(a: LatLng, b: LatLng): number {
  const R = 6371;
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const sinLat = Math.sin(dLat / 2);
  const sinLng = Math.sin(dLng / 2);
  const h =
    sinLat * sinLat +
    Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * sinLng * sinLng;
  return 2 * R * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h));
}

export function estimateUrbanDistanceKm(origin: LatLng, dest: LatLng): number {
  const straight = haversineKm(origin, dest);
  return Math.round(straight * URBAN_ROUTE_FACTOR * 10) / 10;
}

export interface DeliveryQuoteBreakdown {
  distanceKm: number;
  estimatedDriverCost: number;
  shippingCost: number;
  estimatedProfit: number;
  exceedsMotorizedRadius: boolean;
}

/**
 * Fórmula de tarifa tipo inDrive + recojo en proveedor + margen de ganancia.
 * Redondea hacia arriba al entero para proteger siempre tu margen.
 */
export function calculateDeliveryQuote(
  distanceKm: number,
  config: ShippingConfigData
): DeliveryQuoteBreakdown {
  const safeKm = Math.max(0, Math.round(distanceKm * 10) / 10);
  const exceedsMotorizedRadius = safeKm > config.maxDeliveryKm;

  const rawDriverCost =
    (config.baseFare + safeKm * config.perKmRate) *
      (1 + config.trafficBufferPct / 100) +
    config.pickupSurcharge;

  const estimatedDriverCost = roundCurrency(rawDriverCost);

  if (exceedsMotorizedRadius) {
    const agencyCost = Math.ceil(config.limaProvincesFee);
    return {
      distanceKm: safeKm,
      estimatedDriverCost: roundCurrency(Math.max(0, agencyCost - config.profitMargin)),
      shippingCost: agencyCost,
      estimatedProfit: roundCurrency(config.profitMargin),
      exceedsMotorizedRadius: true,
    };
  }

  const rawClientFee = Math.max(config.minLimaFee, rawDriverCost + config.profitMargin);
  const shippingCost = Math.ceil(rawClientFee);
  const estimatedProfit = roundCurrency(shippingCost - estimatedDriverCost);

  return {
    distanceKm: safeKm,
    estimatedDriverCost,
    shippingCost,
    estimatedProfit,
    exceedsMotorizedRadius: false,
  };
}

export const PREVIEW_DISTRICTS: Array<{ name: string; key: string }> = [
  { name: "Jesús María", key: "jesus maria" },
  { name: "San Isidro", key: "san isidro" },
  { name: "Miraflores", key: "miraflores" },
  { name: "San Borja", key: "san borja" },
  { name: "Santiago de Surco", key: "santiago de surco" },
  { name: "Los Olivos", key: "los olivos" },
  { name: "San Juan de Lurigancho", key: "san juan de lurigancho" },
  { name: "Callao", key: "callao" },
  { name: "Ate", key: "ate" },
  { name: "Chorrillos", key: "chorrillos" },
  { name: "Villa El Salvador", key: "villa el salvador" },
  { name: "Puente Piedra", key: "puente piedra" },
  { name: "Lurín", key: "lurin" },
];
