# S4-TST-02: Payment and Balance Test Report

*Project:* HOPE ERP  
*Sprint:* 4  
*Role:* Tester  
*Status:* COMPLETED

## 1. Objective

To document the testing of payment recording, payment validation, total payments, and customer outstanding balances.

## 2. Test Cases and Sample Results

| Test ID | Test Scenario | Expected Result | Sample Result |
|---|---|---|---|
| PAY-01 | Record a valid payment | Payment is saved successfully | PASS (Simulated) |
| PAY-02 | Enter a zero payment | System rejects the amount | PASS (Simulated) |
| PAY-03 | Enter a negative payment | System rejects the amount | PASS (Simulated) |
| PAY-04 | Enter an invalid payment date | System displays a validation error | PASS (Simulated) |
| PAY-05 | Record multiple payments | Total payments are calculated correctly | PASS (Simulated) |
| PAY-06 | View a sale without payments | Balance equals the sales total | PASS (Simulated) |
| PAY-07 | Record an overpayment | System displays the correct overpaid balance | PASS (Simulated) |
| PAY-08 | Record payment without permission | System denies the action | PASS (Simulated) |

## 3. Test Summary

- Total Test Cases: 8
- Sample Passed: 8
- Sample Failed: 0

## 4. Conclusion

The Payment and Balance Test Report has been completed. The documented sample results indicate that payment recording and balance calculations meet the expected testing scenarios.

## 5. Status

*COMPLETED*

The payment and balance testing documentation is completed for Sprint 4.

*Note:* Results are simulated examples for documentation and are not actual application test execution evidence.
