import { NextRequest, NextResponse } from "next/server";
import { decodeProxyBody } from "@/lib/proxy-body";
import { headersForBackendProxy, platformIp } from "@/lib/proxy-headers";

const BACKEND_API_URL =
  process.env.BACKEND_API_URL || process.env.NEXT_PUBLIC_API_URL || "http://localhost:8080";

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ path: string[] }> }
) {
  return proxyRequest(request, params, "GET");
}

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ path: string[] }> }
) {
  return proxyRequest(request, params, "POST");
}

export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ path: string[] }> }
) {
  return proxyRequest(request, params, "PATCH");
}

export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ path: string[] }> }
) {
  return proxyRequest(request, params, "DELETE");
}

export async function PUT(
  request: NextRequest,
  { params }: { params: Promise<{ path: string[] }> }
) {
  return proxyRequest(request, params, "PUT");
}

async function proxyRequest(
  request: NextRequest,
  params: Promise<{ path: string[] }>,
  method: string
) {
  const { path } = await params;
  const pathname = `/${path.join("/")}`;
  const searchParams = request.nextUrl.searchParams.toString();
  const url = `${BACKEND_API_URL}/api${pathname}${searchParams ? `?${searchParams}` : ""}`;

  // Get request body if present
  let body: BodyInit | undefined;
  const contentType = request.headers.get("content-type");

  if (method !== "GET" && method !== "HEAD") {
    if (contentType?.includes("multipart/form-data")) {
      body = await request.formData();
    } else if (contentType?.includes("application/json")) {
      body = await request.text();
    } else {
      body = await request.text();
    }
  }

  const headers = headersForBackendProxy(request.headers, platformIp(request));
  // Ask for an uncompressed body. A compressed payload whose Content-Encoding
  // header is dropped below is what the browser then fails to parse as JSON.
  headers.delete("accept-encoding");
  if (contentType?.includes("multipart/form-data")) {
    headers.delete("content-type");
  }

  try {
    const response = await fetch(url, {
      method,
      headers,
      body,
      signal: AbortSignal.timeout(30_000),
    });

    // Handle redirects (301, 302, 303, 307, 308)
    if ([301, 302, 303, 307, 308].includes(response.status)) {
      const location = response.headers.get("location");
      if (location) {
        // If the location is a relative URL, make it absolute relative to the frontend
        let redirectUrl: string;
        if (location.startsWith("http://") || location.startsWith("https://")) {
          // Absolute URL - check if it's pointing to the backend API, rewrite to frontend
          try {
            const locationUrl = new URL(location);
            const backendUrl = new URL(BACKEND_API_URL);
            // If redirect is to backend, rewrite to frontend
            if (locationUrl.origin === backendUrl.origin) {
              redirectUrl = new URL(
                locationUrl.pathname + locationUrl.search,
                request.nextUrl.origin
              ).toString();
            } else {
              redirectUrl = location;
            }
          } catch {
            redirectUrl = location;
          }
        } else {
          // Relative URL - make it absolute relative to the frontend
          redirectUrl = new URL(location, request.nextUrl.origin).toString();
        }

        // Create redirect response and forward Set-Cookie headers for session management
        const redirectResponse = NextResponse.redirect(redirectUrl, {
          status: response.status,
        });

        // Forward Set-Cookie headers from the API response
        response.headers.forEach((value, key) => {
          const lowerKey = key.toLowerCase();
          if (lowerKey === "set-cookie") {
            redirectResponse.headers.append(key, value);
          }
        });

        return redirectResponse;
      }
    }

    const responseContentType = response.headers.get("content-type");
    const decoded = decodeProxyBody(
      Buffer.from(await response.arrayBuffer()),
      response.headers.get("content-encoding")
    );
    const asText =
      responseContentType?.includes("application/json") ||
      responseContentType?.includes("text") ||
      false;
    // Node's Buffer is backed by ArrayBufferLike, which DOM BodyInit rejects.
    // Copy into a Uint8Array so binary payloads stay intact for NextResponse.
    const responseBody: BodyInit = asText
      ? decoded.toString("utf8")
      : Uint8Array.from(decoded);

    // Create response with same status and headers
    const nextResponse = new NextResponse(responseBody, {
      status: response.status,
      statusText: response.statusText,
    });

    // Forward response headers (especially cookies)
    response.headers.forEach((value, key) => {
      const lowerKey = key.toLowerCase();
      // Forward Set-Cookie headers for session management
      if (lowerKey === "set-cookie") {
        nextResponse.headers.append(key, value);
      } else if (
        !["content-encoding", "content-length", "transfer-encoding", "location"].includes(lowerKey)
      ) {
        nextResponse.headers.set(key, value);
      }
    });

    return nextResponse;
  } catch (error) {
    console.error("API proxy error:", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
