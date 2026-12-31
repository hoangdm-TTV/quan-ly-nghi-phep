/**
 * Điểm import chung cho các server action quản trị nhân sự; mỗi nhóm nằm ở một file trong ./actions/.
 * File này không khai báo "use server": từng file bên dưới tự khai báo và chỉ export đúng action
 * của nó (mọi hàm export từ file "use server" đều gọi được từ trình duyệt).
 */
export type { AdminActionState } from "./action-state";
export { deleteEmployeeAction } from "./actions/delete-employee";
export {
  createDepartmentAction,
  deleteDepartmentAction,
  updateDepartmentAction,
} from "./actions/departments";
export { saveEmployeeAction } from "./actions/save-employee";
export { setLeaveEntitlementAction } from "./actions/set-leave-entitlement";
export { createTeamAction, deleteTeamAction, updateTeamAction } from "./actions/teams";
