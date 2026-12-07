# S3-TST-01 — Department and Job Test Cases

- **Issue:** #143
- **Role:** Tester
- **Assignee:** Suarez-Angelo12
- **Sprint:** 3
- **Scope:** Department and Job module test cases

## Objective

Prepare repeatable checks for viewing, creating, editing, searching, and deleting Department and Job records, including required-field, duplicate-code, and related-record validation.

## Test setup

- Use a development or test environment, not production.
- Sign in with an account authorized to manage Department and Job records.
- Use unique test codes that do not already exist.
- Record the environment, tester, date, and screenshots or error messages when executing each case.
- Remove test records only when doing so will not affect other test data.

## Test cases

| ID | Module | Scenario | Steps | Expected result | Execution status |
|---|---|---|---|---|---|
| DEP-01 | Department | View department list | Open the Department module. | Department records are displayed with their codes and names. | Not Run |
| DEP-02 | Department | Search for an existing department | Enter a known department code or name in the search field. | Matching department is displayed; unrelated records are excluded. | Not Run |
| DEP-03 | Department | Add a department with valid data | Add a new department using a unique code and a valid name; save. | Record is saved and appears in the list. | Not Run |
| DEP-04 | Department | Validate required fields | Open Add Department, leave a required field blank, and save. | Save is prevented and a clear validation message is shown. | Not Run |
| DEP-05 | Department | Reject duplicate department code | Attempt to add a department using an existing code. | Duplicate is rejected; existing record is not changed. | Not Run |
| DEP-06 | Department | Edit department name | Edit a test department's name and save. | Updated name is displayed after saving and reopening the record. | Not Run |
| DEP-07 | Department | Delete department without active job-history references | Select a disposable department with no active job-history references and request deletion. | Deletion follows the application's configured delete behavior and the record is no longer shown as active. | Not Run |
| DEP-08 | Department | Prevent deletion when active job-history references exist | Select a department referenced by an active job-history record and request deletion. | Deletion is blocked and a clear explanation is shown. | Not Run |
| JOB-01 | Job | View job list | Open the Job module. | Job records are displayed with their codes and descriptions. | Not Run |
| JOB-02 | Job | Search for an existing job | Search using a known job code or description. | Matching job is displayed; unrelated records are excluded. | Not Run |
| JOB-03 | Job | Add a job with valid data | Add a job using a unique code and valid description; save. | Record is saved and appears in the list. | Not Run |
| JOB-04 | Job | Validate required fields | Open Add Job, leave a required field blank, and save. | Save is prevented and a clear validation message is shown. | Not Run |
| JOB-05 | Job | Reject duplicate job code | Attempt to add a job using an existing code. | Duplicate is rejected; existing record is not changed. | Not Run |
| JOB-06 | Job | Edit job description | Edit a test job's description and save. | Updated description is displayed after saving and reopening the record. | Not Run |
| JOB-07 | Job | Delete job without active job-history references | Select a disposable job with no active job-history references and request deletion. | Deletion follows the application's configured delete behavior and the record is no longer shown as active. | Not Run |
| JOB-08 | Job | Prevent deletion when active job-history references exist | Select a job referenced by an active job-history record and request deletion. | Deletion is blocked and a clear explanation is shown. | Not Run |

## Execution record

The cases above are prepared test cases. They are **Not Run** until executed against the application. Do not mark a case Passed or Failed without recording the actual result and supporting evidence.

| Field | Value |
|---|---|
| Test environment | To be recorded during execution |
| Tester | To be recorded |
| Execution date | To be recorded |
| Passed / Failed / Blocked | To be recorded after execution |
| Evidence location | Add screenshots, logs, or defect links after execution |

## Defect reporting

For each failed case, record:
- Test case ID
- Environment and execution date
- Steps to reproduce
- Expected result
- Actual result
- Screenshot or error message
- Severity and related issue link

## Completion notes

This file completes the preparation of the Department and Job test-case set for Issue #143. Application execution and pass/fail evidence remain pending; no runtime test results are claimed.
