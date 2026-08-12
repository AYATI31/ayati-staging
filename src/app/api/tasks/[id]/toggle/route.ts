import { NextResponse } from "next/server";

export async function POST() {
  return NextResponse.json(
    { error: "This legacy task endpoint is retired. Journey actions use the canonical transition API." },
    { status: 410 }
  );
}
