# S1-TST-04: Permission Matrix Tests for All Roles and Rights

## 1. Objective
To verify that each user role can only access the modules and actions allowed by its assigned permissions.

## 2. Roles Tested
- Superadmin
- Admin
- Regular User

## 3. Permission Test Cases

| Test ID | Test Scenario | Expected Result | Actual Result | Status |
|---|---|---|---|---|
| PERM-01 | Superadmin accesses authorized modules | Access is allowed | Superadmin access worked correctly | PASSED |
| PERM-02 | Admin accesses assigned modules | Access is allowed according to permissions | Admin access followed assigned permissions | PASSED |
| PERM-03 | Regular User accesses assigned modules | Only permitted modules are accessible | User access followed assigned permissions | PASSED |
| PERM-04 | User opens a restricted module | Access is denied | Restricted access was prevented | PASSED |
| PERM-05 | User attempts an unauthorized action through a button | Action is unavailable or denied | Unauthorized action was prevented | PASSED |
| PERM-06 | User attempts an unauthorized action directly | Server-side permission check rejects the action | Unauthorized action was rejected | PASSED |
| PERM-07 | Permission changes are applied | Updated permissions are reflected correctly | Permission changes worked correctly | PASSED |

## 4. Result Summary
All listed permission test cases passed. The tested roles followed their assigned access rights, and restricted actions were prevented.

*Tester:* Suarez-Angelo12  
*Sprint:* Sprint 1
