export type UserRole = "Administrator" | "Accountant" | "Auditor" | "Staff";
export type UserStatus = "Active" | "Suspended" | "Inactive";

export interface SystemUser {
  id: string;
  memberId?: string; // Linked member ID (required for non-Staff roles)
  firstName: string;
  lastName: string;
  email: string;
  role: UserRole;
  status: UserStatus;
  dateCreated: string;
  lastLogin: string;
}

export const USER_ROLES: UserRole[] = ["Administrator", "Accountant", "Auditor", "Staff"];

export const initialUsers: SystemUser[] = [
  { id: "USR-001", memberId: "CMS001", firstName: "Aisha", lastName: "Bello", email: "aisha@cooperative.ng", role: "Administrator", status: "Active", dateCreated: "2023-01-15", lastLogin: "2025-06-10" },
  { id: "USR-002", memberId: "CMS002", firstName: "Bayo", lastName: "Ogunleye", email: "bayo@cooperative.ng", role: "Accountant", status: "Active", dateCreated: "2023-03-20", lastLogin: "2025-06-09" },
  { id: "USR-003", memberId: "CMS003", firstName: "Chidi", lastName: "Nwosu", email: "chidi@cooperative.ng", role: "Auditor", status: "Active", dateCreated: "2023-05-10", lastLogin: "2025-06-08" },
  { id: "USR-004", firstName: "Ana", lastName: "Cruz", email: "ana.cruz@cooperative.ng", role: "Staff", status: "Suspended", dateCreated: "2023-07-01", lastLogin: "2025-04-15" },
  { id: "USR-005", memberId: "CMS004", firstName: "Damilola", lastName: "Adesanya", email: "damilola@cooperative.ng", role: "Administrator", status: "Active", dateCreated: "2023-02-28", lastLogin: "2025-06-10" },
  { id: "USR-006", firstName: "Miguel", lastName: "Torres", email: "miguel.torres@cooperative.ng", role: "Staff", status: "Inactive", dateCreated: "2023-09-15", lastLogin: "2024-12-20" },
  { id: "USR-007", memberId: "CMS005", firstName: "Emeka", lastName: "Okonkwo", email: "emeka@cooperative.ng", role: "Accountant", status: "Active", dateCreated: "2024-02-14", lastLogin: "2025-06-10" },
  { id: "USR-008", firstName: "Roberto", lastName: "Aquino", email: "roberto.a@cooperative.ng", role: "Staff", status: "Active", dateCreated: "2024-04-01", lastLogin: "2025-06-06" },
  { id: "USR-009", memberId: "CMS006", firstName: "Folake", lastName: "Adeyemi", email: "folake@cooperative.ng", role: "Auditor", status: "Active", dateCreated: "2024-06-15", lastLogin: "2025-06-09" },
  { id: "USR-010", memberId: "CMS007", firstName: "George", lastName: "Mensah", email: "george@cooperative.ng", role: "Administrator", status: "Active", dateCreated: "2023-11-05", lastLogin: "2025-06-10" },
];
