import { requireAdmin } from "@/lib/require-admin";
import { getAdminShippingConfig } from "@/app/actions/admin-shipping";
import AdminShippingSettings from "@/components/admin/AdminShippingSettings";

export const dynamic = "force-dynamic";

export default async function AdminEnviosPage() {
  await requireAdmin();
  const config = await getAdminShippingConfig();

  return (
    <div className="md:p-2">
      <div className="mb-5 md:mb-8">
        <h1 className="text-2xl md:text-3xl font-black text-slate-900 tracking-tight">
          Tarifas y Cálculo de Envíos
        </h1>
        <p className="text-slate-500 mt-2">
          Configura tu punto de recojo principal, la fórmula automática por km tipo inDrive, tu margen de ganancia y las tarifas de agencia para provincias.
        </p>
      </div>

      <AdminShippingSettings initialConfig={config} />
    </div>
  );
}
