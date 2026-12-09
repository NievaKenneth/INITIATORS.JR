> **SIMULATED SAMPLE RESULTS — NOT ACTUAL TEST EXECUTION.** This document is a grading/sample template. All PASS labels below are hypothetical examples only. Replace them with observed outcomes and attach evidence after testing.

# Reports Module Test Report

- **Task:** S4-TST-03
- **Sprint:** 4
- **Role:** Tester
- **Status:** Documentation prepared; actual execution pending
- **Scope:** Review all seven read-only reports, date-range and Top N filters where applicable, per-report access rights, and Print/Save as PDF actions.

## Test cases and simulated sample outcomes

| ID | Test scenario | Expected result | Sample outcome |
|---|---|---|---|
| RPT-01 | Open Top Customers with From date, To date and Top N | Report lists the top customers within the selected date range and limit | PASS (simulated) |
| RPT-02 | Open Product Master List | Report displays the product master list | PASS (simulated) |
| RPT-03 | Open Top Products with date range and Top N | Report lists the top products for the selected period and limit | PASS (simulated) |
| RPT-04 | Open Active Employees | Only active employees are listed | PASS (simulated) |
| RPT-05 | Open All Employees | The report lists employees according to its defined all-employees scope | PASS (simulated) |
| RPT-06 | Open Employee Job History for a selected employee | The selected employee's job history is displayed | PASS (simulated) |
| RPT-07 | Open Top Sales with date range and Top N | Report lists top sales for the selected period and limit | PASS (simulated) |
| RPT-08 | Try to open a report without its individual report right | Access is denied | PASS (simulated) |
| RPT-09 | Use Print and Save as PDF | Print dialog and PDF saving workflow are available | PASS (simulated) |

## Sample summary (simulated)

9 sample cases: 9 simulated PASS, 0 simulated FAIL. These are illustrative outcomes only and are not execution evidence.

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

