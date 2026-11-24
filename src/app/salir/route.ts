import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { GALLETA } from "@/lib/acceso";

export async function POST(req: Request) {
  (await cookies()).delete(GALLETA);
  return NextResponse.redirect(new URL("/login", req.url), 303);
}
