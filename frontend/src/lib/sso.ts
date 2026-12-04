export type SsoSearch = { ticket?: string };

export const validateSsoSearch = (search: Record<string, unknown>): SsoSearch => {
  const ticket =
    typeof search.ticket === "string" && search.ticket.trim() ? search.ticket : search.token;
  return {
    ticket: typeof ticket === "string" && ticket.trim() ? ticket.trim() : undefined,
  };
};
