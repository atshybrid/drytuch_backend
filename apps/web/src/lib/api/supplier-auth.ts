const TOKEN_KEY = 'gumasta_supplier_token';

export function getSupplierToken() {
  if (typeof window === 'undefined') return null;
  return localStorage.getItem(TOKEN_KEY);
}

export function setSupplierToken(token: string) {
  localStorage.setItem(TOKEN_KEY, token);
}

export function clearSupplierToken() {
  localStorage.removeItem(TOKEN_KEY);
}
