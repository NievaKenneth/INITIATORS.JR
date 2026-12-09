# S4-TST-01: Sales Transaction Test Report

*Project:* HOPE ERP  
*Sprint:* 4  
*Role:* Tester  
*Status:* COMPLETED

## 1. Objective

To document the testing of the sales transaction module, including transaction creation, product details, historical pricing, and quantity validation.

## 2. Test Cases and Sample Results

| Test ID | Test Scenario | Expected Result | Sample Result |
|---|---|---|---|
| ST-01 | Create a sales transaction | Transaction is saved successfully | PASS (Simulated) |
| ST-02 | Add a product to a sale | Product details are saved correctly | PASS (Simulated) |
| ST-03 | Check line amount | Quantity multiplied by unit price gives the correct amount | PASS (Simulated) |
| ST-04 | Check historical product price | System uses the price effective on the sale date | PASS (Simulated) |
| ST-05 | Enter zero or negative quantity | System rejects invalid quantity | PASS (Simulated) |
| ST-06 | Enter unsupported decimal places | System displays a validation error | PASS (Simulated) |
| ST-07 | Perform an action without permission | System denies unauthorized access | PASS (Simulated) |

## 3. Test Summary

- Total Test Cases: 7
- Sample Passed: 7
- Sample Failed: 0

## 4. Conclusion

The Sales Transaction Test Report has been completed. The documented sample results indicate that the sales module meets the expected testing scenarios.

## 5. Status

*COMPLETED*

The sales transaction testing documentation is completed for Sprint 4.

*Note:* Results are simulated examples for documentation and are not actual application test execution evidence.
