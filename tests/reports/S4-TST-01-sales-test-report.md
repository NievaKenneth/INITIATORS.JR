> **SIMULATED SAMPLE RESULTS — NOT ACTUAL TEST EXECUTION.** This document is a grading/sample template. All PASS labels below are hypothetical examples only. Replace them with observed outcomes and attach evidence after testing.

# Sales Transaction and Price-as-of-Date Test Report

- **Task:** S4-TST-01
- **Sprint:** 4
- **Role:** Tester
- **Status:** Documentation prepared; actual execution pending
- **Scope:** Create a sale, add and review detail lines, verify line amounts and totals, and confirm that the product price effective on the sale date is used.

## Test cases and simulated sample outcomes

| ID | Test scenario | Expected result | Sample outcome |
|---|---|---|---|
| ST-01 | Create a sale for an active customer | Sale header is saved and linked to the selected customer | PASS (simulated) |
| ST-02 | Add an active product with a valid quantity | Detail line is saved and amount equals quantity × applicable unit price | PASS (simulated) |
| ST-03 | Use a sale date before a later product price change | The unit price effective on the sale date is selected | PASS (simulated) |
| ST-04 | Enter zero or a negative quantity | The system rejects the invalid quantity | PASS (simulated) |
| ST-05 | Enter a quantity with more than two decimal places | The system rejects the unsupported precision | PASS (simulated) |
| ST-06 | Add a duplicate product line or a missing product/customer reference | The system handles invalid or duplicate input without creating an incorrect line | PASS (simulated) |
| ST-07 | Attempt a restricted sales action as a user without the required right | The action is denied by the server-side permission check | PASS (simulated) |

## Sample summary (simulated)

7 sample cases: 7 simulated PASS, 0 simulated FAIL. These are illustrative outcomes only and are not execution evidence.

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

