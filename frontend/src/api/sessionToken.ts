const tokenKey = 'stockflow.accessToken'

export function readToken() {
  return sessionStorage.getItem(tokenKey)
}

export function writeToken(token: string | null) {
  if (token) sessionStorage.setItem(tokenKey, token)
  else sessionStorage.removeItem(tokenKey)
}
