import type {
  AuctionListResponse,
  AuctionStatus,
  CreateRfqInput,
  PlaceBidInput,
  PlaceBidResult,
  RfqDetail,
  Supplier,
} from "@gavel/shared";

export class ApiError extends Error {
  readonly status: number;
  readonly code: string;
  readonly details?: unknown;

  constructor(
    status: number,
    code: string,
    message: string,
    details?: unknown,
  ) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  let response: Response;
  try {
    response = await fetch(`/api${path}`, {
      ...init,
      headers: {
        ...(init?.body ? { "Content-Type": "application/json" } : {}),
        ...init?.headers,
      },
    });
  } catch {
    throw new ApiError(
      0,
      "NETWORK_ERROR",
      "Could not reach the auction service. Check that the API is running.",
    );
  }

  if (!response.ok) {
    let code = "REQUEST_FAILED";
    let message = `Request failed with status ${response.status}.`;
    let details: unknown;
    try {
      const body = (await response.json()) as {
        error?: { code?: string; message?: string; details?: unknown };
      };
      code = body.error?.code ?? code;
      message = body.error?.message ?? message;
      details = body.error?.details;
    } catch {
      // Keep the fallback message when the server returns a non-JSON page.
    }
    throw new ApiError(response.status, code, message, details);
  }

  return (await response.json()) as T;
}

export interface ListAuctionsParams {
  status?: AuctionStatus;
  q?: string;
}

export const api = {
  async listAuctions(params: ListAuctionsParams = {}): Promise<AuctionListResponse> {
    const search = new URLSearchParams();
    if (params.status) search.set("status", params.status);
    if (params.q) search.set("q", params.q);
    const suffix = search.toString() ? `?${search.toString()}` : "";
    return request<AuctionListResponse>(`/rfqs${suffix}`);
  },

  async getAuction(id: string): Promise<RfqDetail> {
    const response = await request<{ data: RfqDetail }>(`/rfqs/${id}`);
    return response.data;
  },

  async createAuction(input: CreateRfqInput): Promise<RfqDetail> {
    const response = await request<{ data: RfqDetail }>("/rfqs", {
      method: "POST",
      body: JSON.stringify(input),
    });
    return response.data;
  },

  async placeBid(id: string, input: PlaceBidInput): Promise<PlaceBidResult> {
    const response = await request<{ data: PlaceBidResult }>(
      `/rfqs/${id}/bids`,
      { method: "POST", body: JSON.stringify(input) },
    );
    return response.data;
  },

  async listSuppliers(): Promise<Supplier[]> {
    const response = await request<{ data: Supplier[] }>("/suppliers");
    return response.data;
  },
};
