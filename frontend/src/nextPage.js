/** The log in page, set to come back here afterwards. */
export const loginHref = (to = window.location.pathname + window.location.search) => `/login?next=${encodeURIComponent(to)}`

/** Where to go after logging in. Only pages of this site: anything else could lead people to a fake one. */
export function afterLogin(params, user) {
  const next = params.get('next') ?? ''
  if (/^\/(?![/\\])/.test(next) && !/^\/(login|register)\b/.test(next)) return next
  return user.role === 'creator' ? '/studio' : '/'
}
