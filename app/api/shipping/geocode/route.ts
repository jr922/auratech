import { NextResponse } from "next/server";
import { isWithinLimaCallaoBounds } from "@/lib/shipping";

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const query = searchParams.get("q")?.trim() || "";
  const district = searchParams.get("district")?.trim() || "";
  const department = searchParams.get("department")?.trim() || "Lima";

  if (query.length < 3) {
    return NextResponse.json({ found: false });
  }

  const searchText = [query, district, department, "Peru"].filter(Boolean).join(", ");
  const params = new URLSearchParams({
    q: searchText,
    format: "json",
    limit: "1",
    countrycodes: "pe",
    viewbox: "-77.24,-11.70,-76.62,-12.56",
    bounded: "1",
  });

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 3500);

  try {
    const res = await fetch(
      `https://nominatim.openstreetmap.org/search?${params.toString()}`,
      {
        signal: controller.signal,
        headers: {
          "User-Agent": "AuraTech-Peru/1.0 (https://auratech.pe)",
          "Accept-Language": "es",
        },
        cache: "no-store",
      }
    );

    if (!res.ok) {
      return NextResponse.json({ found: false });
    }

    const data = (await res.json()) as Array<{
      lat: string;
      lon: string;
      display_name?: string;
    }>;

    const first = data[0];
    if (!first) {
      return NextResponse.json({ found: false });
    }

    const lat = parseFloat(first.lat);
    const lng = parseFloat(first.lon);
    if (!isWithinLimaCallaoBounds(lat, lng)) {
      return NextResponse.json({ found: false });
    }

    return NextResponse.json({
      found: true,
      lat,
      lng,
      displayName: first.display_name || searchText,
    });
  } catch {
    return NextResponse.json({ found: false });
  } finally {
    clearTimeout(timeout);
  }
}
