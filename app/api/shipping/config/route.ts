import { NextResponse } from "next/server";
import { getShippingConfig } from "@/lib/shipping-server";

export async function GET() {
  const config = await getShippingConfig();
  return NextResponse.json({
    minLimaFee: Math.ceil(config.minLimaFee),
    limaProvincesFee: Math.ceil(config.limaProvincesFee),
    provincesFee: Math.ceil(config.provincesFee),
  });
}
