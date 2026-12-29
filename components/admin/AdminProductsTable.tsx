"use client";

import { useMemo, useState } from "react";
import {
  updateProductStock,
  updateProductPricing,
  bulkUpdateProductDiscounts,
} from "@/app/actions/admin-products";
import { toast } from "sonner";
import {
  Search,
  Package,
  Save,
  Eye,
  Tag,
  Percent,
  RotateCcw,
  X,
  ChevronLeft,
  ChevronRight,
  CheckSquare,
  Sparkles,
  AlertCircle,
} from "lucide-react";
import Link from "next/link";
import Image from "next/image";

export type AdminProduct = {
  id: string;
  name: string;
  slug: string;
  price: number;
  originalPrice: number | null;
  stock: number;
  images: string;
  category: { id: string; name: string } | null;
  brand: { id: string; name: string } | null;
};

type ProductDraft = {
  price: string;
  originalPrice: string;
  stock: string;
  percentInput?: string;
};

type DiscountFilter = "all" | "discounted" | "regular";

function roundCurrency(value: number): number {
  return Math.round(value * 100) / 100;
}

function getFirstImage(imagesJson: string): string {
  try {
    const parsed = JSON.parse(imagesJson);
    if (Array.isArray(parsed) && parsed[0]) return parsed[0];
  } catch {}
  return "/placeholder.webp";
}

function hasValidDiscount(price: number, originalPrice: number | null): boolean {
  return originalPrice !== null && Number.isFinite(originalPrice) && originalPrice > price;
}

function calcDiscountPercent(price: number, originalPrice: number | null): number {
  if (!hasValidDiscount(price, originalPrice)) return 0;
  return Math.round((1 - price / originalPrice!) * 100);
}

function parseOptionalNumber(raw: string): number | null {
  const trimmed = raw.trim();
  if (trimmed === "") return null;
  const num = Number(trimmed);
  return Number.isFinite(num) ? num : NaN;
}

export default function AdminProductsTable({
  initialProducts,
}: {
  initialProducts: AdminProduct[];
}) {
  const [products, setProducts] = useState<AdminProduct[]>(initialProducts);
  const [search, setSearch] = useState("");
  const [discountFilter, setDiscountFilter] = useState<DiscountFilter>("all");
  const [categoryFilter, setCategoryFilter] = useState<string>("all");
  const [brandFilter, setBrandFilter] = useState<string>("all");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(25);

  const [drafts, setDrafts] = useState<Record<string, ProductDraft>>({});
  const [loadingId, setLoadingId] = useState<string | null>(null);
  const [savingAll, setSavingAll] = useState(false);

  // Selección para acciones masivas
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [bulkPercent, setBulkPercent] = useState("15");
  const [bulkBase, setBulkBase] = useState<"regular" | "current">("regular");
  const [bulkLoading, setBulkLoading] = useState(false);

  // Opciones únicas de filtros
  const categories = useMemo(() => {
    const map = new Map<string, string>();
    for (const p of products) {
      if (p.category?.id) map.set(p.category.id, p.category.name);
    }
    return Array.from(map.entries())
      .map(([id, name]) => ({ id, name }))
      .sort((a, b) => a.name.localeCompare(b.name, "es"));
  }, [products]);

  const brands = useMemo(() => {
    const map = new Map<string, string>();
    for (const p of products) {
      if (p.brand?.id) map.set(p.brand.id, p.brand.name);
    }
    return Array.from(map.entries())
      .map(([id, name]) => ({ id, name }))
      .sort((a, b) => a.name.localeCompare(b.name, "es"));
  }, [products]);

  // Estadísticas rápidas
  const stats = useMemo(() => {
    let discountedCount = 0;
    let percentSum = 0;
    for (const p of products) {
      if (hasValidDiscount(p.price, p.originalPrice)) {
        discountedCount++;
        percentSum += calcDiscountPercent(p.price, p.originalPrice);
      }
    }
    return {
      total: products.length,
      discounted: discountedCount,
      regular: products.length - discountedCount,
      avgDiscount: discountedCount > 0 ? Math.round(percentSum / discountedCount) : 0,
    };
  }, [products]);

  // Filtrado
  const filteredProducts = useMemo(() => {
    const q = search.trim().toLowerCase();
    return products.filter((p) => {
      if (q) {
        const matchesText =
          p.name.toLowerCase().includes(q) ||
          (p.category?.name.toLowerCase().includes(q) ?? false) ||
          (p.brand?.name.toLowerCase().includes(q) ?? false);
        if (!matchesText) return false;
      }

      if (categoryFilter !== "all" && p.category?.id !== categoryFilter) {
        return false;
      }

      if (brandFilter !== "all" && p.brand?.id !== brandFilter) {
        return false;
      }

      const isDiscounted = hasValidDiscount(p.price, p.originalPrice);
      if (discountFilter === "discounted" && !isDiscounted) return false;
      if (discountFilter === "regular" && isDiscounted) return false;

      return true;
    });
  }, [products, search, categoryFilter, brandFilter, discountFilter]);

  const totalPages = Math.max(1, Math.ceil(filteredProducts.length / pageSize));
  const safePage = Math.min(page, totalPages);
  const paginatedProducts = useMemo(() => {
    const start = (safePage - 1) * pageSize;
    return filteredProducts.slice(start, start + pageSize);
  }, [filteredProducts, safePage, pageSize]);

  // Helpers de borradores
  const getDraft = (product: AdminProduct): ProductDraft => {
    if (drafts[product.id]) return drafts[product.id];
    const hasOrig = hasValidDiscount(product.price, product.originalPrice);
    return {
      price: String(product.price),
      originalPrice: hasOrig && product.originalPrice !== null ? String(product.originalPrice) : "",
      stock: String(product.stock),
    };
  };

  const getDraftValidation = (product: AdminProduct) => {
    const d = getDraft(product);
    const parsedPrice = Number(d.price);
    const parsedOrig = parseOptionalNumber(d.originalPrice);
    const parsedStock = parseInt(d.stock, 10);

    let priceError: string | null = null;
    if (!Number.isFinite(parsedPrice) || parsedPrice <= 0) {
      priceError = "Precio inválido";
    } else if (Number.isNaN(parsedOrig)) {
      priceError = "Precio regular inválido";
    } else if (parsedOrig !== null && parsedOrig <= parsedPrice) {
      priceError = "Precio regular debe ser mayor al precio venta";
    }

    const stockError =
      !Number.isInteger(parsedStock) || parsedStock < 0 ? "Stock inválido" : null;

    const currentValidOrig = hasValidDiscount(product.price, product.originalPrice)
      ? product.originalPrice
      : null;

    const priceChanged =
      Number.isFinite(parsedPrice) && roundCurrency(parsedPrice) !== roundCurrency(product.price);
    const origChanged =
      !Number.isNaN(parsedOrig) &&
      (parsedOrig === null ? null : roundCurrency(parsedOrig)) !==
        (currentValidOrig === null ? null : roundCurrency(currentValidOrig));
    const stockChanged = Number.isInteger(parsedStock) && parsedStock !== product.stock;

    const isDirty = drafts[product.id] !== undefined && (priceChanged || origChanged || stockChanged);
    const liveDiscountPct =
      !priceError && parsedOrig !== null && parsedOrig > parsedPrice
        ? calcDiscountPercent(parsedPrice, parsedOrig)
        : 0;

    return {
      draft: d,
      parsedPrice,
      parsedOrig,
      parsedStock,
      priceError,
      stockError,
      priceChanged: priceChanged || origChanged,
      stockChanged,
      isDirty,
      liveDiscountPct,
    };
  };

  const updateDraft = (product: AdminProduct, updater: (prev: ProductDraft) => ProductDraft) => {
    setDrafts((prev) => {
      const current = prev[product.id] ?? getDraft(product);
      return { ...prev, [product.id]: updater(current) };
    });
  };

  const handlePriceChange = (product: AdminProduct, val: string) => {
    updateDraft(product, (prev) => ({
      ...prev,
      price: val,
      percentInput: undefined,
    }));
  };

  const handleOriginalPriceChange = (product: AdminProduct, val: string) => {
    updateDraft(product, (prev) => ({
      ...prev,
      originalPrice: val,
      percentInput: undefined,
    }));
  };

  const handlePercentChange = (product: AdminProduct, val: string) => {
    updateDraft(product, (prev) => {
      const trimmed = val.trim();
      if (trimmed === "") {
        return { ...prev, percentInput: "" };
      }

      const pct = Number(trimmed);
      if (!Number.isFinite(pct) || pct < 0 || pct > 95) {
        return { ...prev, percentInput: val };
      }

      // Base para el cálculo: usa el precio regular del borrador si existe,
      // o el precio regular guardado, o el precio guardado del producto.
      const draftOrig = parseOptionalNumber(prev.originalPrice);
      const savedBase =
        product.originalPrice !== null && product.originalPrice > product.price
          ? product.originalPrice
          : product.price;
      const basePrice =
        draftOrig !== null && Number.isFinite(draftOrig) && draftOrig > 0
          ? draftOrig
          : savedBase;

      if (pct === 0) {
        return {
          ...prev,
          price: String(roundCurrency(basePrice)),
          originalPrice: "",
          percentInput: "0",
        };
      }

      const newSalePrice = roundCurrency(basePrice * (1 - pct / 100));
      return {
        ...prev,
        originalPrice: String(roundCurrency(basePrice)),
        price: String(newSalePrice),
        percentInput: val,
      };
    });
  };

  const handleClearDiscount = (product: AdminProduct, restoreRegular: boolean) => {
    updateDraft(product, (prev) => {
      const draftOrig = parseOptionalNumber(prev.originalPrice);
      const regularPrice =
        draftOrig !== null && Number.isFinite(draftOrig) && draftOrig > 0
          ? draftOrig
          : product.originalPrice;

      return {
        ...prev,
        price: restoreRegular && regularPrice ? String(roundCurrency(regularPrice)) : prev.price,
        originalPrice: "",
        percentInput: undefined,
      };
    });
  };

  const handleStockChange = (product: AdminProduct, val: string) => {
    updateDraft(product, (prev) => ({
      ...prev,
      stock: val,
    }));
  };

  const handleDiscard = (productId: string) => {
    setDrafts((prev) => {
      const next = { ...prev };
      delete next[productId];
      return next;
    });
  };

  const saveSingleProduct = async (product: AdminProduct, silent = false): Promise<boolean> => {
    const v = getDraftValidation(product);
    if (!v.isDirty) return true;

    if (v.priceError) {
      if (!silent) toast.error(`${product.name}: ${v.priceError}`);
      return false;
    }
    if (v.stockError) {
      if (!silent) toast.error(`${product.name}: ${v.stockError}`);
      return false;
    }

    let updatedPrice = product.price;
    let updatedOriginal = product.originalPrice;
    let updatedStock = product.stock;

    if (v.priceChanged) {
      const res = await updateProductPricing(
        product.id,
        roundCurrency(v.parsedPrice),
        v.parsedOrig === null ? null : roundCurrency(v.parsedOrig)
      );
      if (!res.success) {
        if (!silent) toast.error(res.error || "Error al actualizar precio/descuento");
        return false;
      }
      updatedPrice = res.price ?? roundCurrency(v.parsedPrice);
      updatedOriginal = res.originalPrice ?? null;
    }

    if (v.stockChanged) {
      const res = await updateProductStock(product.id, v.parsedStock);
      if (!res.success) {
        if (!silent) toast.error(res.error || "Error al actualizar stock");
        return false;
      }
      updatedStock = v.parsedStock;
    }

    setProducts((prev) =>
      prev.map((p) =>
        p.id === product.id
          ? { ...p, price: updatedPrice, originalPrice: updatedOriginal, stock: updatedStock }
          : p
      )
    );
    handleDiscard(product.id);
    return true;
  };

  const handleSave = async (product: AdminProduct) => {
    setLoadingId(product.id);
    const ok = await saveSingleProduct(product);
    if (ok) toast.success("Cambios guardados");
    setLoadingId(null);
  };

  const dirtyProducts = useMemo(
    () => products.filter((p) => getDraftValidation(p).isDirty),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [products, drafts]
  );

  const handleSaveAllDirty = async () => {
    if (dirtyProducts.length === 0) return;
    setSavingAll(true);
    let saved = 0;
    let failed = 0;

    for (const product of dirtyProducts) {
      const ok = await saveSingleProduct(product, true);
      if (ok) saved++;
      else failed++;
    }

    if (saved > 0) toast.success(`${saved} producto(s) actualizados`);
    if (failed > 0) toast.error(`${failed} producto(s) tienen errores y no se guardaron`);
    setSavingAll(false);
  };

  // Selección masiva
  const pageIds = paginatedProducts.map((p) => p.id);
  const allPageSelected = pageIds.length > 0 && pageIds.every((id) => selectedIds.has(id));

  const toggleSelectOne = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const toggleSelectPage = () => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (allPageSelected) {
        pageIds.forEach((id) => next.delete(id));
      } else {
        pageIds.forEach((id) => next.add(id));
      }
      return next;
    });
  };

  const selectAllFiltered = () => {
    setSelectedIds(new Set(filteredProducts.map((p) => p.id)));
  };

  const clearSelection = () => setSelectedIds(new Set());

  const handleBulkApply = async () => {
    const pct = Number(bulkPercent);
    if (!Number.isFinite(pct) || pct <= 0 || pct > 95) {
      toast.error("Ingresa un porcentaje válido entre 1% y 95%");
      return;
    }
    const ids = Array.from(selectedIds);
    if (ids.length === 0) return;

    setBulkLoading(true);
    const res = await bulkUpdateProductDiscounts({
      mode: "apply_percentage",
      productIds: ids,
      percentage: pct,
      base: bulkBase,
    });

    if (res.success && res.updated) {
      const map = new Map(res.updated.map((u) => [u.id, u]));
      setProducts((prev) =>
        prev.map((p) => {
          const upd = map.get(p.id);
          return upd ? { ...p, price: upd.price, originalPrice: upd.originalPrice } : p;
        })
      );
      setDrafts((prev) => {
        const next = { ...prev };
        ids.forEach((id) => delete next[id]);
        return next;
      });
      toast.success(`Descuento del ${pct}% aplicado a ${res.updated.length} producto(s)`);
      clearSelection();
    } else {
      toast.error(res.error || "No se pudo aplicar el descuento masivo");
    }
    setBulkLoading(false);
  };

  const handleBulkRemove = async (mode: "remove_keep_sale" | "remove_restore_regular") => {
    const ids = Array.from(selectedIds);
    if (ids.length === 0) return;

    setBulkLoading(true);
    const res = await bulkUpdateProductDiscounts({ mode, productIds: ids });

    if (res.success && res.updated) {
      const map = new Map(res.updated.map((u) => [u.id, u]));
      setProducts((prev) =>
        prev.map((p) => {
          const upd = map.get(p.id);
          return upd ? { ...p, price: upd.price, originalPrice: upd.originalPrice } : p;
        })
      );
      setDrafts((prev) => {
        const next = { ...prev };
        ids.forEach((id) => delete next[id]);
        return next;
      });
      toast.success(
        mode === "remove_restore_regular"
          ? `Descuento quitado y precio regular restaurado en ${res.updated.length} producto(s)`
          : `Precio tachado eliminado en ${res.updated.length} producto(s)`
      );
      clearSelection();
    } else {
      toast.error(res.error || "No se pudieron quitar los descuentos");
    }
    setBulkLoading(false);
  };

  const resetFilters = () => {
    setSearch("");
    setDiscountFilter("all");
    setCategoryFilter("all");
    setBrandFilter("all");
    setPage(1);
  };

  const hasActiveFilters =
    search.trim() !== "" ||
    discountFilter !== "all" ||
    categoryFilter !== "all" ||
    brandFilter !== "all";

  return (
    <div className="space-y-4">
      {/* Tarjetas de resumen de ofertas */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-sm">
          <p className="text-xs font-bold uppercase tracking-wider text-slate-400">Total catálogo</p>
          <p className="text-2xl font-black text-slate-900 mt-1">{stats.total}</p>
        </div>
        <button
          type="button"
          onClick={() => {
            setDiscountFilter(discountFilter === "discounted" ? "all" : "discounted");
            setPage(1);
          }}
          className={`text-left rounded-2xl border p-4 shadow-sm transition ${
            discountFilter === "discounted"
              ? "bg-emerald-50 border-emerald-400 ring-2 ring-emerald-200"
              : "bg-white border-slate-200 hover:border-emerald-300"
          }`}
        >
          <div className="flex items-center justify-between">
            <p className="text-xs font-bold uppercase tracking-wider text-emerald-600">En oferta</p>
            <Tag className="w-4 h-4 text-emerald-500" />
          </div>
          <p className="text-2xl font-black text-slate-900 mt-1">{stats.discounted}</p>
        </button>
        <button
          type="button"
          onClick={() => {
            setDiscountFilter(discountFilter === "regular" ? "all" : "regular");
            setPage(1);
          }}
          className={`text-left rounded-2xl border p-4 shadow-sm transition ${
            discountFilter === "regular"
              ? "bg-slate-100 border-slate-400 ring-2 ring-slate-200"
              : "bg-white border-slate-200 hover:border-slate-300"
          }`}
        >
          <p className="text-xs font-bold uppercase tracking-wider text-slate-500">Sin descuento</p>
          <p className="text-2xl font-black text-slate-900 mt-1">{stats.regular}</p>
        </button>
        <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-sm">
          <div className="flex items-center justify-between">
            <p className="text-xs font-bold uppercase tracking-wider text-blue-600">Desc. promedio</p>
            <Percent className="w-4 h-4 text-blue-500" />
          </div>
          <p className="text-2xl font-black text-slate-900 mt-1">
            {stats.avgDiscount > 0 ? `-${stats.avgDiscount}%` : "0%"}
          </p>
        </div>
      </div>

      {/* Contenedor principal */}
      <div className="bg-white rounded-2xl shadow-sm border border-slate-200 overflow-hidden">
        {/* Barra de búsqueda y filtros */}
        <div className="p-4 md:p-5 border-b border-slate-200 space-y-3">
          <div className="flex flex-col lg:flex-row gap-3 lg:items-center justify-between">
            <div className="relative flex-1 max-w-md">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
              <input
                type="text"
                placeholder="Buscar por nombre, marca o categoría..."
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setPage(1);
                }}
                className="w-full pl-9 pr-4 py-2 text-sm border border-slate-300 rounded-xl focus:ring-2 focus:ring-blue-500 focus:outline-none transition"
              />
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <select
                value={discountFilter}
                onChange={(e) => {
                  setDiscountFilter(e.target.value as DiscountFilter);
                  setPage(1);
                }}
                className="text-sm px-3 py-2 border border-slate-300 rounded-xl bg-white text-slate-700 focus:ring-2 focus:ring-blue-500 focus:outline-none"
                aria-label="Filtrar por estado de descuento"
              >
                <option value="all">Todos los precios</option>
                <option value="discounted">Solo con descuento</option>
                <option value="regular">Solo sin descuento</option>
              </select>

              <select
                value={categoryFilter}
                onChange={(e) => {
                  setCategoryFilter(e.target.value);
                  setPage(1);
                }}
                className="text-sm px-3 py-2 border border-slate-300 rounded-xl bg-white text-slate-700 focus:ring-2 focus:ring-blue-500 focus:outline-none max-w-[180px]"
                aria-label="Filtrar por categoría"
              >
                <option value="all">Todas las categorías</option>
                {categories.map((cat) => (
                  <option key={cat.id} value={cat.id}>
                    {cat.name}
                  </option>
                ))}
              </select>

              <select
                value={brandFilter}
                onChange={(e) => {
                  setBrandFilter(e.target.value);
                  setPage(1);
                }}
                className="text-sm px-3 py-2 border border-slate-300 rounded-xl bg-white text-slate-700 focus:ring-2 focus:ring-blue-500 focus:outline-none max-w-[160px]"
                aria-label="Filtrar por marca"
              >
                <option value="all">Todas las marcas</option>
                {brands.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name}
                  </option>
                ))}
              </select>

              {hasActiveFilters && (
                <button
                  type="button"
                  onClick={resetFilters}
                  className="text-xs font-bold text-slate-500 hover:text-slate-800 px-2.5 py-2 rounded-xl hover:bg-slate-100 transition"
                >
                  Limpiar filtros
                </button>
              )}

              {dirtyProducts.length > 0 && (
                <button
                  type="button"
                  onClick={handleSaveAllDirty}
                  disabled={savingAll}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-blue-600 text-white text-sm font-bold rounded-xl hover:bg-blue-700 transition disabled:opacity-50"
                >
                  <Save className="w-4 h-4" />
                  {savingAll ? "Guardando..." : `Guardar todos (${dirtyProducts.length})`}
                </button>
              )}
            </div>
          </div>

          {/* Barra de acciones masivas */}
          {selectedIds.size > 0 && (
            <div className="p-3.5 rounded-xl bg-blue-50 border border-blue-200 flex flex-col xl:flex-row xl:items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2 text-sm">
                <span className="inline-flex items-center gap-1.5 font-bold text-blue-900">
                  <CheckSquare className="w-4 h-4 text-blue-600" />
                  {selectedIds.size} seleccionado(s)
                </span>
                {selectedIds.size < filteredProducts.length && (
                  <button
                    type="button"
                    onClick={selectAllFiltered}
                    className="text-xs font-bold text-blue-700 underline hover:text-blue-900"
                  >
                    Seleccionar los {filteredProducts.length} filtrados
                  </button>
                )}
                <button
                  type="button"
                  onClick={clearSelection}
                  className="text-xs font-semibold text-slate-500 hover:text-slate-800"
                >
                  Deseleccionar
                </button>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <div className="flex items-center gap-1.5 bg-white border border-blue-200 rounded-lg px-2 py-1">
                  <Sparkles className="w-4 h-4 text-blue-600 shrink-0" />
                  <input
                    type="number"
                    min={1}
                    max={95}
                    value={bulkPercent}
                    onChange={(e) => setBulkPercent(e.target.value)}
                    className="w-14 text-sm font-bold text-slate-900 focus:outline-none text-center"
                    aria-label="Porcentaje de descuento masivo"
                  />
                  <span className="text-xs font-bold text-slate-500">% sobre</span>
                  <select
                    value={bulkBase}
                    onChange={(e) => setBulkBase(e.target.value as "regular" | "current")}
                    className="text-xs font-semibold text-slate-700 bg-transparent focus:outline-none"
                  >
                    <option value="regular">Precio regular</option>
                    <option value="current">Precio actual</option>
                  </select>
                </div>

                <button
                  type="button"
                  onClick={handleBulkApply}
                  disabled={bulkLoading}
                  className="px-3 py-1.5 bg-blue-600 text-white text-xs font-bold rounded-lg hover:bg-blue-700 transition disabled:opacity-50"
                >
                  {bulkLoading ? "Aplicando..." : "Aplicar %"}
                </button>

                <button
                  type="button"
                  onClick={() => handleBulkRemove("remove_restore_regular")}
                  disabled={bulkLoading}
                  className="px-3 py-1.5 bg-white border border-slate-300 text-slate-700 text-xs font-bold rounded-lg hover:bg-slate-100 transition disabled:opacity-50"
                  title="Quita la oferta y devuelve el precio de venta al precio regular"
                >
                  Volver a precio regular
                </button>

                <button
                  type="button"
                  onClick={() => handleBulkRemove("remove_keep_sale")}
                  disabled={bulkLoading}
                  className="px-3 py-1.5 bg-white border border-slate-300 text-slate-600 text-xs font-semibold rounded-lg hover:bg-slate-100 transition disabled:opacity-50"
                  title="Mantiene el precio actual y solo elimina el precio tachado"
                >
                  Solo quitar tachado
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Vista Desktop: Tabla */}
        <div className="hidden lg:block overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-slate-500 text-xs font-bold uppercase tracking-wider">
                <th className="p-3.5 w-10">
                  <input
                    type="checkbox"
                    checked={allPageSelected}
                    onChange={toggleSelectPage}
                    className="w-4 h-4 rounded border-slate-300 text-blue-600 focus:ring-blue-500 cursor-pointer"
                    aria-label="Seleccionar todos los productos de esta página"
                  />
                </th>
                <th className="p-3.5">Producto</th>
                <th className="p-3.5">Precio Antes (S/)</th>
                <th className="p-3.5">Precio Venta (S/)</th>
                <th className="p-3.5">Descuento</th>
                <th className="p-3.5">Stock</th>
                <th className="p-3.5 text-center">Acciones</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {paginatedProducts.length === 0 ? (
                <tr>
                  <td colSpan={7} className="p-10 text-center text-slate-500">
                    <Package className="w-12 h-12 mx-auto text-slate-300 mb-3" />
                    No se encontraron productos con esos filtros.
                  </td>
                </tr>
              ) : (
                paginatedProducts.map((product) => {
                  const v = getDraftValidation(product);
                  const isSelected = selectedIds.has(product.id);
                  const percentDisplay =
                    v.draft.percentInput !== undefined
                      ? v.draft.percentInput
                      : v.liveDiscountPct > 0
                      ? String(v.liveDiscountPct)
                      : "";

                  return (
                    <tr
                      key={product.id}
                      className={`transition ${
                        v.isDirty
                          ? "bg-blue-50/40"
                          : isSelected
                          ? "bg-slate-50/80"
                          : "hover:bg-slate-50"
                      }`}
                    >
                      <td className="p-3.5">
                        <input
                          type="checkbox"
                          checked={isSelected}
                          onChange={() => toggleSelectOne(product.id)}
                          className="w-4 h-4 rounded border-slate-300 text-blue-600 focus:ring-blue-500 cursor-pointer"
                          aria-label={`Seleccionar ${product.name}`}
                        />
                      </td>

                      <td className="p-3.5 max-w-[300px]">
                        <div className="flex items-center gap-3">
                          <div className="w-11 h-11 rounded-lg bg-slate-100 overflow-hidden relative shrink-0">
                            <Image
                              src={getFirstImage(product.images)}
                              alt={product.name}
                              fill
                              sizes="44px"
                              className="object-cover"
                            />
                          </div>
                          <div className="min-w-0">
                            <p className="font-bold text-slate-900 text-sm line-clamp-1" title={product.name}>
                              {product.name}
                            </p>
                            <p className="text-xs text-slate-500 truncate">
                              {product.brand?.name || "Sin marca"}
                              {product.category?.name ? ` · ${product.category.name}` : ""}
                            </p>
                          </div>
                        </div>
                      </td>

                      {/* Precio regular / tachado */}
                      <td className="p-3.5">
                        <div className="flex items-center gap-1">
                          <input
                            type="number"
                            step="0.01"
                            min="0"
                            placeholder="Sin oferta"
                            value={v.draft.originalPrice}
                            onChange={(e) => handleOriginalPriceChange(product, e.target.value)}
                            onKeyDown={(e) => e.key === "Enter" && handleSave(product)}
                            className={`w-24 px-2 py-1.5 text-sm border rounded-lg focus:ring-2 focus:ring-blue-500 focus:outline-none ${
                              v.priceError && v.draft.originalPrice !== ""
                                ? "border-red-400 bg-red-50 text-red-900"
                                : v.draft.originalPrice !== ""
                                ? "border-slate-300 text-slate-500 line-through"
                                : "border-slate-200 text-slate-400"
                            }`}
                          />
                          {v.draft.originalPrice !== "" && (
                            <button
                              type="button"
                              onClick={() => handleClearDiscount(product, false)}
                              className="p-1 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-md transition"
                              title="Quitar precio tachado (mantener precio venta)"
                            >
                              <X className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </td>

                      {/* Precio de venta */}
                      <td className="p-3.5">
                        <input
                          type="number"
                          step="0.01"
                          min="0.01"
                          value={v.draft.price}
                          onChange={(e) => handlePriceChange(product, e.target.value)}
                          onKeyDown={(e) => e.key === "Enter" && handleSave(product)}
                          className={`w-24 px-2 py-1.5 text-sm font-bold border rounded-lg focus:ring-2 focus:ring-blue-500 focus:outline-none ${
                            v.priceError
                              ? "border-red-400 bg-red-50 text-red-900"
                              : "border-slate-300 text-slate-900"
                          }`}
                        />
                        {v.priceError && (
                          <p className="mt-1 text-[11px] font-semibold text-red-600 flex items-center gap-1 max-w-[170px] leading-tight">
                            <AlertCircle className="w-3 h-3 shrink-0" />
                            {v.priceError}
                          </p>
                        )}
                      </td>

                      {/* % Descuento editable */}
                      <td className="p-3.5">
                        <div className="flex items-center gap-1.5">
                          <div className="relative flex items-center">
                            <input
                              type="number"
                              min={0}
                              max={95}
                              placeholder="0"
                              value={percentDisplay}
                              onChange={(e) => handlePercentChange(product, e.target.value)}
                              onKeyDown={(e) => e.key === "Enter" && handleSave(product)}
                              className={`w-16 pl-2 pr-5 py-1.5 text-sm font-bold border rounded-lg focus:ring-2 focus:ring-blue-500 focus:outline-none ${
                                v.liveDiscountPct > 0
                                  ? "border-emerald-300 bg-emerald-50 text-emerald-700"
                                  : "border-slate-200 text-slate-500"
                              }`}
                              aria-label={`Porcentaje de descuento de ${product.name}`}
                            />
                            <span className="absolute right-2 text-xs font-bold text-slate-400 pointer-events-none">
                              %
                            </span>
                          </div>
                          {v.liveDiscountPct > 0 && (
                            <span className="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-700 text-xs font-black whitespace-nowrap">
                              -{v.liveDiscountPct}%
                            </span>
                          )}
                        </div>
                      </td>

                      {/* Stock */}
                      <td className="p-3.5">
                        <input
                          type="number"
                          min={0}
                          value={v.draft.stock}
                          onChange={(e) => handleStockChange(product, e.target.value)}
                          onKeyDown={(e) => e.key === "Enter" && handleSave(product)}
                          className={`w-20 px-2 py-1.5 text-sm border rounded-lg focus:ring-2 focus:ring-blue-500 focus:outline-none ${
                            v.stockError
                              ? "border-red-400 bg-red-50"
                              : product.stock <= 5
                              ? "border-orange-300 bg-orange-50"
                              : "border-slate-300"
                          }`}
                        />
                      </td>

                      {/* Acciones */}
                      <td className="p-3.5">
                        <div className="flex items-center justify-center gap-1.5">
                          {v.isDirty && (
                            <>
                              <button
                                type="button"
                                onClick={() => handleSave(product)}
                                disabled={loadingId === product.id || Boolean(v.priceError || v.stockError)}
                                className="p-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition disabled:opacity-40"
                                title="Guardar cambios"
                              >
                                <Save className="w-4 h-4" />
                              </button>
                              <button
                                type="button"
                                onClick={() => handleDiscard(product.id)}
                                disabled={loadingId === product.id}
                                className="p-2 text-slate-500 hover:text-slate-800 hover:bg-slate-200 rounded-lg transition"
                                title="Descartar cambios"
                              >
                                <RotateCcw className="w-4 h-4" />
                              </button>
                            </>
                          )}
                          <Link
                            href={`/producto/${product.slug}`}
                            target="_blank"
                            className="p-2 text-slate-500 hover:text-blue-600 hover:bg-blue-50 rounded-lg transition"
                            title="Ver en tienda"
                          >
                            <Eye className="w-4 h-4" />
                          </Link>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* Vista móvil y tablet: tarjetas */}
        <div className="lg:hidden divide-y divide-slate-100">
          {paginatedProducts.length > 0 && (
            <div className="px-4 py-2.5 bg-slate-50 flex items-center justify-between border-b border-slate-100">
              <label className="flex items-center gap-2 text-xs font-bold text-slate-600 cursor-pointer">
                <input
                  type="checkbox"
                  checked={allPageSelected}
                  onChange={toggleSelectPage}
                  className="w-4 h-4 rounded border-slate-300 text-blue-600"
                />
                Seleccionar página ({paginatedProducts.length})
              </label>
              <span className="text-xs text-slate-400 font-semibold">
                {filteredProducts.length} resultados
              </span>
            </div>
          )}

          {paginatedProducts.length === 0 ? (
            <div className="p-8 text-center text-slate-500">
              <Package className="w-12 h-12 mx-auto text-slate-300 mb-3" />
              No se encontraron productos con esos filtros.
            </div>
          ) : (
            paginatedProducts.map((product) => {
              const v = getDraftValidation(product);
              const isSelected = selectedIds.has(product.id);
              const percentDisplay =
                v.draft.percentInput !== undefined
                  ? v.draft.percentInput
                  : v.liveDiscountPct > 0
                  ? String(v.liveDiscountPct)
                  : "";

              return (
                <div
                  key={product.id}
                  className={`p-4 flex flex-col gap-3 ${v.isDirty ? "bg-blue-50/40" : ""}`}
                >
                  <div className="flex items-start gap-3">
                    <input
                      type="checkbox"
                      checked={isSelected}
                      onChange={() => toggleSelectOne(product.id)}
                      className="mt-1 w-4 h-4 rounded border-slate-300 text-blue-600 shrink-0"
                      aria-label={`Seleccionar ${product.name}`}
                    />
                    <div className="w-14 h-14 rounded-lg bg-slate-100 overflow-hidden relative shrink-0">
                      <Image
                        src={getFirstImage(product.images)}
                        alt={product.name}
                        fill
                        sizes="56px"
                        className="object-cover"
                      />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-start justify-between gap-2">
                        <p className="font-bold text-slate-900 line-clamp-2 text-sm leading-snug">
                          {product.name}
                        </p>
                        {v.liveDiscountPct > 0 && (
                          <span className="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-700 text-xs font-black shrink-0">
                            -{v.liveDiscountPct}%
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-slate-500 truncate mt-0.5">
                        {product.brand?.name || "Sin marca"}
                        {product.category?.name ? ` · ${product.category.name}` : ""}
                      </p>
                    </div>
                    <Link
                      href={`/producto/${product.slug}`}
                      target="_blank"
                      className="p-2 text-slate-500 hover:text-blue-600 hover:bg-blue-50 rounded-lg transition shrink-0"
                      title="Ver en tienda"
                    >
                      <Eye className="w-5 h-5" />
                    </Link>
                  </div>

                  <div className="grid grid-cols-2 gap-2.5">
                    <label className="text-[11px] font-bold text-slate-400 uppercase">
                      Precio Antes (S/)
                      <div className="mt-1 relative flex items-center">
                        <input
                          type="number"
                          inputMode="decimal"
                          step="0.01"
                          placeholder="Sin oferta"
                          value={v.draft.originalPrice}
                          onChange={(e) => handleOriginalPriceChange(product, e.target.value)}
                          className={`w-full pl-3 pr-8 py-2 text-sm text-slate-700 normal-case border rounded-lg focus:ring-1 focus:ring-blue-500 focus:outline-none ${
                            v.priceError && v.draft.originalPrice !== ""
                              ? "border-red-400 bg-red-50"
                              : "border-slate-300"
                          }`}
                        />
                        {v.draft.originalPrice !== "" && (
                          <button
                            type="button"
                            onClick={() => handleClearDiscount(product, false)}
                            className="absolute right-2 p-1 text-slate-400 hover:text-red-600"
                            title="Quitar oferta"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </label>

                    <label className="text-[11px] font-bold text-slate-400 uppercase">
                      Precio Venta (S/)
                      <input
                        type="number"
                        inputMode="decimal"
                        step="0.01"
                        value={v.draft.price}
                        onChange={(e) => handlePriceChange(product, e.target.value)}
                        className={`mt-1 w-full px-3 py-2 text-sm font-bold text-slate-900 normal-case border rounded-lg focus:ring-1 focus:ring-blue-500 focus:outline-none ${
                          v.priceError ? "border-red-400 bg-red-50" : "border-slate-300"
                        }`}
                      />
                    </label>

                    <label className="text-[11px] font-bold text-slate-400 uppercase">
                      % Descuento
                      <div className="mt-1 relative flex items-center">
                        <input
                          type="number"
                          inputMode="numeric"
                          min={0}
                          max={95}
                          placeholder="0"
                          value={percentDisplay}
                          onChange={(e) => handlePercentChange(product, e.target.value)}
                          className={`w-full pl-3 pr-7 py-2 text-sm font-bold normal-case border rounded-lg focus:ring-1 focus:ring-blue-500 focus:outline-none ${
                            v.liveDiscountPct > 0
                              ? "border-emerald-300 bg-emerald-50 text-emerald-700"
                              : "border-slate-300 text-slate-700"
                          }`}
                        />
                        <span className="absolute right-2.5 text-xs font-bold text-slate-400">
                          %
                        </span>
                      </div>
                    </label>

                    <label className="text-[11px] font-bold text-slate-400 uppercase">
                      Stock
                      <input
                        type="number"
                        inputMode="numeric"
                        value={v.draft.stock}
                        onChange={(e) => handleStockChange(product, e.target.value)}
                        className={`mt-1 w-full px-3 py-2 text-sm text-slate-900 normal-case border rounded-lg focus:ring-1 focus:ring-blue-500 focus:outline-none ${
                          product.stock <= 5 ? "border-orange-300 bg-orange-50" : "border-slate-300"
                        }`}
                      />
                    </label>
                  </div>

                  {v.priceError && (
                    <p className="text-xs font-semibold text-red-600 flex items-center gap-1">
                      <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                      {v.priceError}
                    </p>
                  )}

                  {v.isDirty && (
                    <div className="flex items-center gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() => handleSave(product)}
                        disabled={loadingId === product.id || Boolean(v.priceError || v.stockError)}
                        className="flex-1 inline-flex items-center justify-center gap-2 py-2.5 bg-blue-600 text-white text-sm font-bold rounded-lg hover:bg-blue-700 transition disabled:opacity-40"
                      >
                        <Save className="w-4 h-4" />
                        {loadingId === product.id ? "Guardando..." : "Guardar cambios"}
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDiscard(product.id)}
                        disabled={loadingId === product.id}
                        className="px-3 py-2.5 border border-slate-300 text-slate-600 text-sm font-bold rounded-lg hover:bg-slate-100 transition"
                        title="Descartar"
                      >
                        <RotateCcw className="w-4 h-4" />
                      </button>
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>

        {/* Paginación */}
        {filteredProducts.length > 0 && (
          <div className="p-4 border-t border-slate-200 bg-slate-50/70 flex flex-col sm:flex-row items-center justify-between gap-3 text-sm">
            <div className="flex items-center gap-3 text-slate-500">
              <span>
                Mostrando{" "}
                <strong className="text-slate-800">
                  {(safePage - 1) * pageSize + 1}–
                  {Math.min(safePage * pageSize, filteredProducts.length)}
                </strong>{" "}
                de <strong className="text-slate-800">{filteredProducts.length}</strong>
              </span>
              <select
                value={pageSize}
                onChange={(e) => {
                  setPageSize(Number(e.target.value));
                  setPage(1);
                }}
                className="text-xs px-2 py-1 border border-slate-300 rounded-lg bg-white text-slate-700"
                aria-label="Productos por página"
              >
                <option value={25}>25 / pág.</option>
                <option value={50}>50 / pág.</option>
                <option value={100}>100 / pág.</option>
              </select>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                disabled={safePage <= 1}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-slate-700 font-semibold hover:bg-slate-100 disabled:opacity-40 transition"
              >
                <ChevronLeft className="w-4 h-4" />
                Anterior
              </button>
              <span className="text-xs font-bold text-slate-600 px-2">
                Pág. {safePage} / {totalPages}
              </span>
              <button
                type="button"
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                disabled={safePage >= totalPages}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-slate-700 font-semibold hover:bg-slate-100 disabled:opacity-40 transition"
              >
                Siguiente
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
