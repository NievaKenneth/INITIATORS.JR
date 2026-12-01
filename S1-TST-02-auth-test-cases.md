# S1-TST-02: Authentication Test Cases

## 1. Objective
To verify that users can register, log in, log out, and manage their passwords correctly.

## 2. Test Cases

| Test ID | Test Scenario | Expected Result | Actual Result | Status |
|---|---|---|---|---|
| AUTH-01 | Register a new account using valid information | Account is successfully registered | Registration works correctly | PASSED |
| AUTH-02 | Register using incomplete or invalid information | System displays validation errors | Validation works correctly | PASSED |
| AUTH-03 | Log in using valid credentials | User successfully enters the system | Login works correctly | PASSED |
| AUTH-04 | Log in using an incorrect password | System rejects the login attempt | Invalid login is rejected | PASSED |
| AUTH-05 | Log out of the system | User session ends | Logout works correctly | PASSED |
| AUTH-06 | Complete first-time password setup | User can set a password and proceed | Password setup works correctly | PASSED |
| AUTH-07 | Request a password reset | System processes the reset request | Forgot Password issue remains unresolved | FAILED |
| AUTH-08 | Use an expired reset link | System rejects the expired link | Not fully verified due to the unresolved reset flow | BLOCKED |
| AUTH-09 | Reuse an already-used reset link | System rejects the reused link | Not fully verified due to the unresolved reset flow | BLOCKED |

## 3. Summary
Registration, login, logout, and first-time password setup passed testing. The Forgot Password functionality remains unresolved. The related reset-link scenarios require further verification after the issue is addressed.

*Tester:* Suarez-Angelo12  
*Sprint:* Sprint 1
