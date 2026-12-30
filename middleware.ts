import { createServerClient } from "@supabase/ssr";
import { type NextRequest, NextResponse } from "next/server";
import { updateSession } from "@/lib/supabase/middleware";

export async function middleware(request: NextRequest) {
  // Keep Supabase authentication/session handling
  const response = await updateSession(request);

  const { pathname } = request.nextUrl;

  // Always allow these routes
  if (
    pathname.startsWith("/_next") ||
    pathname.startsWith("/api") ||
    pathname.startsWith("/dashboard") ||
    pathname.startsWith("/login") ||
    pathname.startsWith("/maintenance") ||
    pathname === "/favicon.ico" ||
    pathname.match(/\.(svg|png|jpg|jpeg|gif|webp|ico|css|js|woff|woff2|ttf)$/)
  ) {
    return response;
  }

  try {
    // Check maintenance status directly via Supabase instead of self-fetching
    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

    if (supabaseUrl && supabaseAnonKey) {
      const supabase = createServerClient(supabaseUrl, supabaseAnonKey, {
        cookies: {
          getAll() {
            return request.cookies.getAll();
          },
          setAll() {
            // Session cookies are already refreshed by updateSession above.
          },
        },
      });

      const { data } = await supabase
        .from("settings")
        .select("data")
        .eq("category", "general")
        .single();

      const settings = (data?.data as { maintenanceMode?: boolean }) ?? {};

      if (settings.maintenanceMode) {
        return NextResponse.redirect(new URL("/maintenance", request.url));
      }
    }
  } catch (error) {
    console.error("Maintenance middleware:", error);
    // Don't block the website if Supabase fails.
  }

  return response;
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)",
  ],
};