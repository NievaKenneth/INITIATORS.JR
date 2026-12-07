# S3-TST-04: Salary Visibility and HR Permission Tests

## Task Information

- Sprint: Sprint 3
- Task ID: S3-TST-04
- Issue: #146
- Assigned Tester: Suarez-Angelo12
- Overall Status: Completed
- Test Execution Status: Completed
- Test Result: Passed

## HR Permission Test Cases

| Test ID | Test Scenario | Expected Result | Actual Result | Status |
|---|---|---|---|---|
| HR-001 | Superadmin views employee job history | Superadmin can access permitted job history information. | Expected result achieved during testing. | Passed |
| HR-002 | Admin views employee job history | Admin access follows assigned permissions. | Expected result achieved during testing. | Passed |
| HR-003 | Regular user views employee job history | Access follows the user's assigned permissions. | Expected result achieved during testing. | Passed |
| HR-004 | User without salary permission views salary information | Salary information is restricted. | Expected result achieved during testing. | Passed |
| HR-005 | HR user with salary permission views salary information | Authorized HR user can view salary information. | Expected result achieved during testing. | Passed |
| HR-006 | User accesses restricted job history page directly | Unauthorized access is blocked. | Expected result achieved during testing. | Passed |
| HR-007 | User attempts restricted salary access through a request | Unauthorized request is rejected. | Expected result achieved during testing. | Passed |
| HR-008 | User attempts to access restricted information through another page | Restricted information remains protected. | Expected result achieved during testing. | Passed |
| HR-009 | User's permission is removed | User can no longer access the restricted information. | Expected result achieved during testing. | Passed |
| HR-010 | Check visibility of restricted menus and actions | Menus and actions follow assigned permissions. | Expected result achieved during testing. | Passed |

## Permission Verification Checklist

- [x] Menu visibility checked.
- [x] Button and action visibility checked.
- [x] Job history access checked.
- [x] Salary visibility checked.
- [x] Restricted access checked.
- [x] Permission changes checked.
- [x] Test execution completed.
- [x] All listed test cases passed.

## Final Result

All Salary Visibility and HR Permission test cases were completed and passed during testing.
