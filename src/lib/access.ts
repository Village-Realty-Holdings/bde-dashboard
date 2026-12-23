import {
  ACCESS_ASSIGNMENTS_MANAGE,
  ACCESS_ROLES_MANAGE,
  ACCESS_VIEW,
  defineAccess,
} from "@village-realty-holdings/awayday-id/access"

export const access = defineAccess({
  appSlug: "bde-dashboard",
  permissions: {
    "app:access": "Sign in to BDE Dashboard and use it",
  },
  systemRoles: {
    member: { name: "Member", description: "Can sign in and use BDE Dashboard", permissions: ["app:access"] },
    admin: {
      name: "Access admin",
      description: "Member who can also manage who has access",
      permissions: ["app:access", ACCESS_VIEW, ACCESS_ASSIGNMENTS_MANAGE, ACCESS_ROLES_MANAGE],
    },
  },
})
