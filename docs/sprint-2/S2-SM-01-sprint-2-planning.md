# Sprint 2 Planning Notes and Board
**Project:** HOPE, Inc. ERP  
**Sprint:** 2  
**Duration:** Week 3–4  
**Prepared by:** Scrum Master  
**Task ID:** S2-SM-01

## 1. Sprint Goal

Complete the Customer and Product modules with their core list, create, edit, soft-delete, and restore functions. Include price history and current-price display, database support, permission checks, and testing.

By the end of Sprint 2, the team should have working and tested Customer and Product features that follow the project's role and per-action permission requirements.

## 2. Sprint Scope

The main work for this sprint covers:

- Customer list with search and filter
- Customer create and edit
- Customer soft delete and restore
- Product list with search and filter
- Product create and edit
- Product soft delete and restore
- Price history management using effective dates
- Current-price display on the product page
- Database views, queries, constraints, indexes, and demo data
- Permission and regression testing
- UI/UX designs and usability review

## 3. Team Task Board

The team should use the existing GitHub issues for each task. No duplicate issues need to be created.

### Developer

| Task ID | Task | Due |
|---|---|---:|
| S2-DEV-01 | Customer list with search and filter (permission-checked) | Day 2 |
| S2-DEV-02 | Customer create and edit form | Day 3 |
| S2-DEV-03 | Customer soft delete and restore | Day 4 |
| S2-DEV-04 | Product list with search and filter | Day 5 |
| S2-DEV-05 | Product create and edit form | Day 6 |
| S2-DEV-06 | Product soft delete and restore | Day 7 |
| S2-DEV-07 | Price history: add, edit, and delete price with effective date | Day 8 |
| S2-DEV-08 | Current-price display and per-action rights checks | Day 9 |

### DB Admin

| Task ID | Task | Due |
|---|---|---:|
| S2-DBA-01 | Customer and Product active views and indexes | Day 2 |
| S2-DBA-02 | Query for current price as of a given date | Day 4 |
| S2-DBA-03 | Validation constraints for payTerms and unit | Day 5 |
| S2-DBA-04 | Verify child-record delete checks for Customer and Product | Day 6 |
| S2-DBA-05 | Demo data for Customer, Product, and price history | Day 7 |
| S2-DBA-06 | Search performance check and index tuning | Day 9 |

### Tester

| Task ID | Task | Due |
|---|---|---:|
| S2-TST-01 | Customer module test cases | Day 3 |
| S2-TST-02 | Product and price history test cases | Day 5 |
| S2-TST-03 | Soft delete and restore tests, including deletion blocked by active children | Day 7 |
| S2-TST-04 | Per-right permission tests for Customer and Product | Day 8 |
| S2-TST-05 | Sprint 1 regression testing | Day 9 |
| S2-TST-06 | Bug reports and fix verification | Day 9 |

### UI/UX Designer

| Task ID | Task | Due |
|---|---|---:|
| S2-UIX-01 | Customer screen wireframes | Day 2 |
| S2-UIX-02 | Product and price history screen wireframes | Day 3 |
| S2-UIX-03 | High-fidelity mockups and handoff notes | Day 5 |
| S2-UIX-04 | Empty, error, and confirm-delete states | Day 7 |
| S2-UIX-05 | Usability review of built screens | Day 9 |

### Scrum Master

| Task ID | Task | Due |
|---|---|---:|
| S2-SM-01 | Sprint 2 planning notes and board | Day 1 |
| S2-SM-02 | Follow up Sprint 1 retrospective actions | Day 3 |
| S2-SM-03 | Mid-sprint check and impediment log | Day 5 |
| S2-SM-04 | Update velocity and burndown | Day 8 |
| S2-SM-05 | Sprint 2 review and retrospective report | Day 10 |

## 4. Sprint Timeline

| Sprint Period | Main Activities |
|---|---|
| Week 3 | Begin Customer and Product work, database preparation, initial wireframes, and test-case preparation. |
| Week 3–4 | Continue forms, soft delete and restore, price history, database validation, and UI/UX handoff. |
| Week 4 | Complete permission checks, regression tests, performance checks, bug verification, and usability review. |
| Final Sprint Day | Conduct Sprint 2 review and retrospective. |

The exact task due days are listed in the team task board above.

## 5. Proposed Acceptance Criteria

The sprint can be considered successful when:

1. Customer and Product lists support the planned search and filter functions.
2. Authorized users can create and edit Customer and Product records.
3. Soft-deleted records can be restored, and deletion rules are respected.
4. Price history supports adding, editing, and deleting prices with effective dates.
5. The product page displays the current price based on the price history.
6. Per-action permissions are checked for the relevant actions.
7. Database constraints, queries, views, and indexes are verified.
8. Tester tasks are completed, and identified bugs are documented and checked after fixes.
9. UI/UX deliverables are handed off and built screens receive a usability review.

## 6. Definition of Done

A task is considered done when:

- The implementation or deliverable matches the task description.
- Required checks or tests have been performed.
- The work has been committed and submitted through its own pull request.
- The pull request has been reviewed and merged.
- The corresponding GitHub issue and task tracker are updated.
- Any known limitations or unresolved bugs are documented.

**Note:** The revised task plan uses one planned PR per task and defines “Merged” as done.

## 7. Dependencies and Risks to Monitor

| Risk or Dependency | Scrum Master Follow-up |
|---|---|
| Customer and Product screens depend on the required database views and queries. | Coordinate the Developer and DB Admin task progress. |
| Create, edit, delete, and restore actions depend on correct permission checks. | Follow up on permission implementation and testing. |
| Price display depends on accurate price history and effective-date logic. | Check that the Developer and DB Admin coordinate their work. |
| Testing depends on available demo data and completed features. | Coordinate the DB Admin, Developer, and Tester. |
| Bugs may affect the planned completion dates. | Record blockers and discuss their priority with the team. |

## 8. Scrum Master Monitoring Plan

- **Day 1:** Confirm sprint scope, existing issues, task owners, and expected deliverables.
- **Day 3:** Follow up on Sprint 1 retrospective actions and check early progress.
- **Day 5:** Conduct the mid-sprint check and record blockers or impediments.
- **Day 8:** Update the sprint burndown and team velocity using actual progress.
- **Day 10:** Conduct the sprint review and retrospective, then document completed work and improvement actions.

## 9. GitHub Tracking

All Sprint 2 tasks should be tracked through their existing GitHub issues and corresponding pull requests.

The Scrum Master will monitor:

- Task status and due day
- Assigned team member
- Linked issue and pull request
- Blockers and dependencies
- Review and merge status

**Sprint 2 planning note:** This document serves as the planning reference for Sprint 2. Actual progress, completed work, and unresolved issues should be updated throughout the sprint rather than assumed in advance.
