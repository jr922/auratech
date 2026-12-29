import { getAdminProducts } from "@/app/actions/admin-products";
import AdminProductsTable from "@/components/admin/AdminProductsTable";
import { requireAdmin } from "@/lib/require-admin";

export const dynamic = "force-dynamic";

export default async function AdminProductosPage() {
  await requireAdmin();
  const products = await getAdminProducts();

  return (
    <div className="md:p-2">
      <div className="mb-5 md:mb-8">
        <h1 className="text-2xl md:text-3xl font-black text-slate-900 tracking-tight">Gestión de Productos</h1>
        <p className="text-slate-500 mt-2">Administra inventario, precios regulares, precios de oferta y descuentos por porcentaje o en lote.</p>
      </div>

      <AdminProductsTable initialProducts={products} />
    </div>
  );
}
