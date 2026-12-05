// Response shapes shared by every backend endpoint (backend/API.md → "Response format").
// They mirror backend/src/utils/api-response.ts and backend/src/utils/pagination.ts.

export type ApiSuccess<T> = {
  success: true;
  data: T;
  message?: string;
};

export type ApiErrorBody = {
  success: false;
  error: {
    code: string;
    message: string;
    // Shape depends on the code: field messages for VALIDATION_ERROR,
    // { minimum, subtotal } for MINIMUM_ORDER_NOT_MET, { items } for ITEMS_UNAVAILABLE.
    details?: unknown;
  };
};

export type ApiResponse<T> = ApiSuccess<T> | ApiErrorBody;

export type Pagination = {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
};

export type Paginated<T> = {
  items: T[];
  pagination: Pagination;
};
