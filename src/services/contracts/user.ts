import type { ID, Permission, Role, RoleCode, User, UserInput } from '@/types'

/** /users, /roles */
export interface UserService {
  list(): Promise<User[]>
  get(id: ID): Promise<User>
  create(input: UserInput): Promise<User>
  update(id: ID, input: UserInput): Promise<User>
  remove(id: ID): Promise<void>
  listRoles(): Promise<Role[]>
  updateRolePermissions(code: RoleCode, permissions: Permission[]): Promise<Role>
}
