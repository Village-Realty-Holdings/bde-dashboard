import { createAwaydayIdApp } from "@village-realty-holdings/awayday-id/next"

import { access } from "./access"

export { access }

const auth = createAwaydayIdApp({
  access,
  requiredPermission: "app:access",
  // Daily parity job: no Entra session, guarded by its own shared secret (x-parity-secret).
  publicPaths: ["/api/parity"],
})

export const {
  awaydayId,
  paths,
  proxy,
  routes: {
    start: { GET: startSignIn },
    callback: { GET: finishSignIn },
    signOut: { POST: signOut, DELETE: deleteSession },
  },
} = auth
