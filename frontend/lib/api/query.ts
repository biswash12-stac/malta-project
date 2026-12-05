// "?a=1&b=x" from a plain object. undefined and "" are left out; false is kept, because filters such as
// isActive=false depend on it. Callers that mean "no filter" pass undefined.
export const toQueryString = (query: Record<string, string | number | boolean | undefined>): string => {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(query)) {
    if (value !== undefined && value !== "") params.set(key, String(value));
  }
  const text = params.toString();
  return text ? `?${text}` : "";
};
