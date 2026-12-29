"use client";

import { useMemo, useState } from "react";
import dynamic from "next/dynamic";
import { updateAdminShippingConfig } from "@/app/actions/admin-shipping";
import {
  ShippingConfigData,
  DEFAULT_SHIPPING_CONFIG,
  LIMA_CALLAO_DISTRICT_COORDS,
  PREVIEW_DISTRICTS,
  estimateUrbanDistanceKm,
  calculateDeliveryQuote,
} from "@/lib/shipping";
import { toast } from "sonner";
import {
  MapPin,
  Save,
  RotateCcw,
  Truck,
  Calculator,
  TrendingUp,
  Info,
} from "lucide-react";

const LocationMapPicker = dynamic(
  () => import("@/components/maps/LocationMapPicker"),
  {
    ssr: false,
    loading: () => (
      <div className="w-full h-64 rounded-xl bg-slate-100 border border-slate-200 flex items-center justify-center text-sm text-slate-400 font-semibold">
        Cargando mapa...
      </div>
    ),
  }
);

const ORIGIN_PRESETS = [
  { name: "Centro de Lima (Wilson)", lat: -12.0553, lng: -77.037 },
  { name: "Mesa Redonda / Cercado", lat: -12.0528, lng: -77.0267 },
  { name: "La Victoria (Polvos / Gamarra)", lat: -12.0653, lng: -77.0175 },
  { name: "Miraflores (Compupalace)", lat: -12.1191, lng: -77.029 },
  { name: "San Juan de Lurigancho", lat: -11.9883, lng: -77.0044 },
];

export default function AdminShippingSettings({
  initialConfig,
}: {
  initialConfig: ShippingConfigData;
}) {
  const [config, setConfig] = useState<ShippingConfigData>(initialConfig);
  const [saving, setSaving] = useState(false);

  const updateField = <K extends keyof ShippingConfigData>(
    key: K,
    value: ShippingConfigData[K]
  ) => {
    setConfig((prev) => ({ ...prev, [key]: value }));
  };

  const updateNumeric = (key: keyof ShippingConfigData, raw: string) => {
    const val = raw === "" ? 0 : Number(raw);
    if (Number.isFinite(val)) {
      setConfig((prev) => ({ ...prev, [key]: val }));
    }
  };

  const previewRows = useMemo(() => {
    const origin = { lat: config.originLat, lng: config.originLng };
    return PREVIEW_DISTRICTS.map((d) => {
      const coords = LIMA_CALLAO_DISTRICT_COORDS[d.key];
      const km = estimateUrbanDistanceKm(origin, coords);
      const quote = calculateDeliveryQuote(km, config);
      return {
        name: d.name,
        ...quote,
      };
    });
  }, [config]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    const res = await updateAdminShippingConfig(config);
    if (res.success && res.config) {
      setConfig(res.config);
      toast.success("Configuración de envíos guardada", {
        description: "El checkout ya está calculando con tus nuevas tarifas.",
      });
    } else {
      toast.error(res.error || "Error al guardar la configuración");
    }
    setSaving(false);
  };

  const handleRestoreDefaults = () => {
    setConfig(DEFAULT_SHIPPING_CONFIG);
    toast.info("Valores recomendados cargados (pulsa Guardar para aplicar)");
  };

  return (
    <form onSubmit={handleSave} className="space-y-6">
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
        {/* Columna izquierda: Configuración de fórmula + origen */}
        <div className="xl:col-span-7 space-y-6">
          {/* Punto de origen / Hub de proveedores */}
          <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-5 md:p-6 space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 className="text-lg font-black text-slate-900 flex items-center gap-2">
                  <MapPin className="w-5 h-5 text-blue-600" />
                  1. Punto Base de Recojo (Proveedores)
                </h2>
                <p className="text-xs text-slate-500 mt-1">
                  Desde aquí se calculan los kilómetros reales hasta el domicilio del cliente. Puedes arrastrar el pin o hacer clic en el mapa.
                </p>
              </div>
            </div>

            <div className="flex flex-wrap gap-2">
              {ORIGIN_PRESETS.map((preset) => (
                <button
                  key={preset.name}
                  type="button"
                  onClick={() =>
                    setConfig((prev) => ({
                      ...prev,
                      originName: preset.name,
                      originLat: preset.lat,
                      originLng: preset.lng,
                    }))
                  }
                  className={`text-xs font-bold px-3 py-1.5 rounded-full border transition ${
                    config.originName === preset.name
                      ? "bg-blue-600 text-white border-blue-600"
                      : "bg-slate-50 text-slate-600 border-slate-200 hover:border-blue-300"
                  }`}
                >
                  {preset.name}
                </button>
              ))}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <label className="sm:col-span-1 text-xs font-bold text-slate-500 uppercase">
                Nombre del punto
                <input
                  type="text"
                  value={config.originName}
                  onChange={(e) => updateField("originName", e.target.value)}
                  className="mt-1 w-full px-3 py-2 text-sm text-slate-900 normal-case border border-slate-300 rounded-xl focus:ring-2 focus:ring-blue-500 focus:outline-none"
                />
              </label>
              <label className="text-xs font-bold text-slate-500 uppercase">
                Latitud
                <input
                  type="number"
                  step="0.00001"
                  value={config.originLat}
                  onChange={(e) => updateNumeric("originLat", e.target.value)}
                  className="mt-1 w-full px-3 py-2 text-sm font-mono text-slate-900 border border-slate-300 rounded-xl focus:ring-2 focus:ring-blue-500 focus:outline-none"
                />
              </label>
              <label className="text-xs font-bold text-slate-500 uppercase">
                Longitud
                <input
                  type="number"
                  step="0.00001"
                  value={config.originLng}
                  onChange={(e) => updateNumeric("originLng", e.target.value)}
                  className="mt-1 w-full px-3 py-2 text-sm font-mono text-slate-900 border border-slate-300 rounded-xl focus:ring-2 focus:ring-blue-500 focus:outline-none"
                />
              </label>
            </div>

            <LocationMapPicker
              lat={config.originLat}
              lng={config.originLng}
              zoom={13}
              heightClass="h-56"
              markerColor="#2563eb"
              onChange={(lat, lng) =>
                setConfig((prev) => ({ ...prev, originLat: lat, originLng: lng }))
              }
            />
          </div>

          {/* Fórmula Delivery Lima y Callao */}
          <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-5 md:p-6 space-y-4">
            <h2 className="text-lg font-black text-slate-900 flex items-center gap-2">
              <Calculator className="w-5 h-5 text-emerald-600" />
              2. Fórmula Delivery Lima Metropolitana y Callao (Tipo inDrive)
            </h2>

            <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-600 flex items-start gap-2">
              <Info className="w-4 h-4 text-blue-500 shrink-0 mt-0.5" />
              <span>
                <strong>Cálculo automático:</strong>{" "}
                <code>
                  ((Base + Km × Tarifa/Km) × (1 + Colchón%)) + Recojo Proveedor + Tu Ganancia
                </code>
                , respetando la tarifa mínima y redondeando hacia arriba al sol entero para que nunca pierdas.
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              <label className="text-xs font-bold text-slate-600">
                Tarifa base motorizado (S/)
                <input
                  type="number"
                  step="0.5"
                  min="0"
                  value={config.baseFare}
                  onChange={(e) => updateNumeric("baseFare", e.target.value)}
                  className="mt-1 w-full px-3 py-2.5 text-sm font-bold text-slate-900 border border-slate-300 rounded-xl focus:ring-2 focus:ring-blue-500 focus:outline-none"
                />
                <span className="text-[11px] font-normal text-slate-400">Arranque del viaje</span>
              </label>

              <label className="text-xs font-bold text-slate-600">
                Costo por kilómetro (S/ km)
                <input
                  type="number"
                  step="0.05"
                  min="0.1"
                  value={config.perKmRate}
                  onChange={(e) => updateNumeric("perKmRate", e.target.value)}
                  className="mt-1 w-full px-3 py-2.5 text-sm font-bold text-slate-900 border border-slate-300 rounded-xl focus:ring-2 focus:ring-blue-500 focus:outline-none"
                />
                <span className="text-[11px] font-normal text-slate-400">Rango típico Lima: 1.10 – 1.60</span>
              </label>

              <label className="text-xs font-bold text-slate-600">
                Recojo en proveedor (S/)
                <input
                  type="number"
                  step="0.5"
                  min="0"
                  value={config.pickupSurcharge}
                  onChange={(e) => updateNumeric("pickupSurcharge", e.target.value)}
                  className="mt-1 w-full px-3 py-2.5 text-sm font-bold text-slate-900 border border-slate-300 rounded-xl focus:ring-2 focus:ring-blue-500 focus:outline-none"
                />
                <span className="text-[11px] font-normal text-slate-400">Parada/espera/desvío compra</span>
              </label>

              <label className="text-xs font-bold text-slate-600">
                Colchón tráfico / hora punta (%)
                <input
                  type="number"
                  step="1"
                  min="0"
                  max="100"
                  value={config.trafficBufferPct}
                  onChange={(e) => updateNumeric("trafficBufferPct", e.target.value)}
                  className="mt-1 w-full px-3 py-2.5 text-sm font-bold text-slate-900 border border-slate-300 rounded-xl focus:ring-2 focus:ring-blue-500 focus:outline-none"
                />
                <span className="text-[11px] font-normal text-slate-400">Protección contra alzas de inDrive</span>
              </label>

              <label className="text-xs font-bold text-emerald-700">
                Tu ganancia fija por envío (S/)
                <input
                  type="number"
                  step="0.5"
                  min="0"
                  value={config.profitMargin}
                  onChange={(e) => updateNumeric("profitMargin", e.target.value)}
                  className="mt-1 w-full px-3 py-2.5 text-sm font-black text-emerald-800 bg-emerald-50 border-2 border-emerald-300 rounded-xl focus:ring-2 focus:ring-emerald-500 focus:outline-none"
                />
                <span className="text-[11px] font-normal text-emerald-600">Lo que ganas limpio por delivery</span>
              </label>

              <label className="text-xs font-bold text-slate-600">
                Tarifa mínima Lima/Callao (S/)
                <input
                  type="number"
                  step="1"
                  min="0"
                  value={config.minLimaFee}
                  onChange={(e) => updateNumeric("minLimaFee", e.target.value)}
                  className="mt-1 w-full px-3 py-2.5 text-sm font-bold text-slate-900 border border-slate-300 rounded-xl focus:ring-2 focus:ring-blue-500 focus:outline-none"
                />
                <span className="text-[11px] font-normal text-slate-400">Nunca cobrar menos de esto</span>
              </label>

              <label className="text-xs font-bold text-slate-600">
                Radio máximo motorizado (km)
                <input
                  type="number"
                  step="1"
                  min="5"
                  max="120"
                  value={config.maxDeliveryKm}
                  onChange={(e) => updateNumeric("maxDeliveryKm", e.target.value)}
                  className="mt-1 w-full px-3 py-2.5 text-sm font-bold text-slate-900 border border-slate-300 rounded-xl focus:ring-2 focus:ring-blue-500 focus:outline-none"
                />
                <span className="text-[11px] font-normal text-slate-400">Más lejos pasa a Agencia</span>
              </label>
            </div>
          </div>

          {/* Tarifas de Provincia (Shalom / Olva) */}
          <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-5 md:p-6 space-y-4">
            <h2 className="text-lg font-black text-slate-900 flex items-center gap-2">
              <Truck className="w-5 h-5 text-purple-600" />
              3. Envíos por Agencia — Shalom / Olva (Fuera de Lima Metropolitana)
            </h2>
            <p className="text-xs text-slate-500">
              Incluye tu traslado del proveedor a la agencia + flete Shalom/Olva + tu ganancia. Se aplica automáticamente cuando el cliente selecciona provincias de Lima o cualquier otro departamento del Perú.
            </p>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <label className="text-xs font-bold text-slate-600">
                Lima Provincias (Cañete, Huaral, Barranca, Huaura, etc.) (S/)
                <input
                  type="number"
                  step="1"
                  min="0"
                  value={config.limaProvincesFee}
                  onChange={(e) => updateNumeric("limaProvincesFee", e.target.value)}
                  className="mt-1 w-full px-3 py-2.5 text-sm font-bold text-slate-900 border border-slate-300 rounded-xl focus:ring-2 focus:ring-blue-500 focus:outline-none"
                />
              </label>

              <label className="text-xs font-bold text-slate-600">
                Resto del Perú (Arequipa, Cusco, Trujillo, Piura, etc.) (S/)
                <input
                  type="number"
                  step="1"
                  min="0"
                  value={config.provincesFee}
                  onChange={(e) => updateNumeric("provincesFee", e.target.value)}
                  className="mt-1 w-full px-3 py-2.5 text-sm font-bold text-slate-900 border border-slate-300 rounded-xl focus:ring-2 focus:ring-blue-500 focus:outline-none"
                />
              </label>
            </div>
          </div>

          {/* Botones de acción */}
          <div className="flex flex-wrap items-center gap-3">
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-2 px-6 py-3 bg-blue-600 text-white font-bold rounded-xl hover:bg-blue-700 shadow-sm transition disabled:opacity-50"
            >
              <Save className="w-5 h-5" />
              {saving ? "Guardando..." : "Guardar Tarifas de Envío"}
            </button>
            <button
              type="button"
              onClick={handleRestoreDefaults}
              className="inline-flex items-center gap-2 px-4 py-3 bg-white border border-slate-300 text-slate-700 font-bold rounded-xl hover:bg-slate-50 transition text-sm"
            >
              <RotateCcw className="w-4 h-4" />
              Valores recomendados
            </button>
          </div>
        </div>

        {/* Columna derecha: Simulador en vivo */}
        <div className="xl:col-span-5">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden xl:sticky xl:top-6">
            <div className="p-5 border-b border-slate-200 bg-slate-50">
              <h2 className="text-base font-black text-slate-900 flex items-center gap-2">
                <TrendingUp className="w-5 h-5 text-emerald-600" />
                Simulación en vivo por distrito
              </h2>
              <p className="text-xs text-slate-500 mt-1">
                Estimación desde <strong>{config.originName}</strong> hacia el centro de cada distrito. En el checkout se afina con las coordenadas exactas del cliente.
              </p>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-50/70 border-b border-slate-200 text-slate-500 uppercase font-bold">
                    <th className="py-2.5 px-4">Distrito</th>
                    <th className="py-2.5 px-2 text-right">Km aprox.</th>
                    <th className="py-2.5 px-2 text-right">Delivery</th>
                    <th className="py-2.5 px-2 text-right text-emerald-700">Tu ganancia</th>
                    <th className="py-2.5 px-4 text-right text-slate-900">Cliente paga</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {previewRows.map((row) => (
                    <tr key={row.name} className="hover:bg-slate-50">
                      <td className="py-2.5 px-4 font-semibold text-slate-800">
                        {row.name}
                        {row.exceedsMotorizedRadius && (
                          <span className="ml-1.5 px-1.5 py-0.5 rounded bg-purple-100 text-purple-700 text-[10px] font-bold">
                            Agencia
                          </span>
                        )}
                      </td>
                      <td className="py-2.5 px-2 text-right text-slate-500 font-mono">
                        {row.distanceKm} km
                      </td>
                      <td className="py-2.5 px-2 text-right text-slate-600">
                        S/ {row.estimatedDriverCost.toFixed(2)}
                      </td>
                      <td className="py-2.5 px-2 text-right font-bold text-emerald-700">
                        +S/ {row.estimatedProfit.toFixed(2)}
                      </td>
                      <td className="py-2.5 px-4 text-right font-black text-slate-900 text-sm">
                        S/ {row.shippingCost.toFixed(2)}
                      </td>
                    </tr>
                  ))}
                  <tr className="bg-purple-50/60">
                    <td className="py-2.5 px-4 font-bold text-purple-900" colSpan={3}>
                      Lima Provincias (Cañete, Huaral, Barranca...)
                    </td>
                    <td className="py-2.5 px-2 text-right font-bold text-emerald-700">
                      +S/ {config.profitMargin.toFixed(2)}
                    </td>
                    <td className="py-2.5 px-4 text-right font-black text-purple-900 text-sm">
                      S/ {Math.ceil(config.limaProvincesFee).toFixed(2)}
                    </td>
                  </tr>
                  <tr className="bg-purple-50/60">
                    <td className="py-2.5 px-4 font-bold text-purple-900" colSpan={3}>
                      Provincias del Perú (Shalom / Olva)
                    </td>
                    <td className="py-2.5 px-2 text-right font-bold text-emerald-700">
                      +S/ {config.profitMargin.toFixed(2)}
                    </td>
                    <td className="py-2.5 px-4 text-right font-black text-purple-900 text-sm">
                      S/ {Math.ceil(config.provincesFee).toFixed(2)}
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </div>
    </form>
  );
}
