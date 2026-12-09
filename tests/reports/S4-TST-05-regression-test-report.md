> **SIMULATED SAMPLE RESULTS — NOT ACTUAL TEST EXECUTION.** This document is a grading/sample template. All PASS labels below are hypothetical examples only. Replace them with observed outcomes and attach evidence after testing.

# Full Regression Test Report

- **Task:** S4-TST-05
- **Sprint:** 4
- **Role:** Tester
- **Status:** Documentation prepared; actual execution pending
- **Scope:** Run a cross-module regression checklist covering Customers, Products, Human Resources, Sales, Reports, permissions, validation, soft deletion/restoration, and audit fields.

## Test cases and simulated sample outcomes

| ID | Test scenario | Expected result | Sample outcome |
|---|---|---|---|
| REG-01 | Customers: create, search, edit and review an active record | Customer CRUD and search work without affecting unrelated records | PASS (simulated) |
| REG-02 | Products: review product details and price history | Product information and effective price history are displayed correctly | PASS (simulated) |
| REG-03 | Human Resources: review employees, jobs, departments and job history | HR records and relationships display correctly | PASS (simulated) |
| REG-04 | Sales: create and review a transaction and its detail lines | Sales data and calculated totals remain consistent | PASS (simulated) |
| REG-05 | Payments: add payments and review balances | Payment totals and balances remain consistent | PASS (simulated) |
| REG-06 | Reports: open the seven reports with valid filters | Reports return data within their defined scope | PASS (simulated) |
| REG-07 | Permissions: attempt actions with and without assigned rights | Restricted actions are denied server-side | PASS (simulated) |
| REG-08 | Soft delete and restore an eligible record | Deleted rows are hidden from User views and can be restored by an authorized role | PASS (simulated) |
| REG-09 | Review Status and Stamp after Add/Edit/Delete | Status and Stamp reflect the latest record state and activity | PASS (simulated) |
| REG-10 | Review audit records after a data change | Audit entry records the relevant action and user information | PASS (simulated) |

## Sample summary (simulated)

10 sample cases: 10 simulated PASS, 0 simulated FAIL. These are illustrative outcomes only and are not execution evidence.

## Evidence to collect during actual testing

- Screenshot or screen recording for each executed scenario.
- Test account/role and relevant test data identifiers (do not include passwords or secrets).
- SQL/query output or application result where applicable.
- Actual outcome, date tested, tester, and issue/defect reference for each failed case.

## Notes and limitations

- No live application test is claimed by this document.
- No sample outcome is evidence that the feature currently works.
- For permission tests, verify both the visible UI and server-side denial of unauthorized actions.
- Use test data or a staging environment for actions that change or delete records.
- Update the sample outcome column to **PASS**, **FAIL**, or **BLOCKED** only after performing the test.

## Final status

**PENDING — test execution and evidence collection are not yet complete.**

