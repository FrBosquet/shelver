// Vercel Function for every Better Auth route. vercel.json rewrites /api/auth/* here;
// the handler reads the original path from the request URL.
import { handleAuthRequest } from '../server/runtime.js'

export default { fetch: handleAuthRequest }
