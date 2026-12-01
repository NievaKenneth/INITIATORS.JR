# S1-TST-03: User Management and Superadmin Controls

## 1. Objective
To verify that user management functions work correctly and that Superadmin controls are protected.

## 2. Test Cases

| Test ID | Test Scenario | Expected Result | Actual Result | Status |
|---|---|---|---|---|
| USER-01 | Add a new user | New user is added successfully | User was added successfully | PASSED |
| USER-02 | Edit existing user information | User information is updated | User information was updated successfully | PASSED |
| USER-03 | Block a user | Selected user is blocked | Blocking function worked correctly | PASSED |
| USER-04 | Unblock a user | Selected user is unblocked | Unblocking function worked correctly | PASSED |
| USER-05 | Check a pending user account | Pending approval status is handled correctly | Pending user management worked correctly | PASSED |
| USER-06 | Assign an administrator role | Administrator designation is applied correctly | Role assignment worked correctly | PASSED |
| USER-07 | Admin attempts to view or edit Superadmin | Access is denied | Admin access restriction worked correctly | PASSED |
| USER-08 | Attempt to disable or remove the last Superadmin | System prevents the action | Protection worked correctly | PASSED |

## 3. Summary
All listed user management and Superadmin control test cases passed. No unresolved issues were recorded for this testing area.

*Tester:* Suarez-Angelo12  
*Sprint:* Sprint 1
