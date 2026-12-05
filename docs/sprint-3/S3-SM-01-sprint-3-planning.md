# Sprint 3 Planning Notes and Board

**Project:** HOPE, Inc. ERP  
**Sprint:** 3  
**Duration:** Weeks 5–6 (two weeks)  
**Prepared by:** Scrum Master (JPF / JPFGIT1018)  
**Task ID:** S3-SM-01  
**Planning issue:** #155

## 1. Sprint Goal

Deliver the Human Resources module foundation and core workflows for Departments, Jobs, and Employees, including employee job history with effective dates and salary information. Ensure HR information is protected by the required per-right permissions, supported by database rules, and covered by testing.

## 2. Sprint Scope

Sprint 3 focuses on the Human Resources module, as defined in the project roadmap:

- Department and job management.
- Employee list, search, filtering, creation, editing, soft delete, and restore.
- Employee profile and job timeline.
- Job history for promotions and transfers, including effective dates and salary.
- View Job History permission for restricting job history and salary visibility.
- Database views/queries, validation, employee-user linkage, child-record delete checks, HR demo data, indexes, and backup/restore script.
- UI/UX wireframes, mockups, handoff notes, and usability review.
- HR test cases, permission tests, regression testing, and bug verification.

## 3. Team Assignments

| Role | Assigned member | GitHub username |
|---|---|---|
| DB Admin | Kenneth Nieva | @NievaKenneth |
| Developer | Witherbrand | @witherbrando |
| UI/UX Designer | Witherbrand | @witherbrando |
| Tester | Angelo | @Suarez-Angelo12 |
| Scrum Master | JPF | @JPFGIT1018 |

## 4. Sprint 3 Task Board

The board below is based on the 30 Sprint 3 issues already created in GitHub. “Open” reflects the issue state at planning time; it does not claim that work has started or been completed.

| Task ID | GitHub Issue | Task | Owner | Planned due | Issue state |
|---|---:|---|---|---|---|
| S3-DBA-01 | #137 | Views/queries: employee current job and department | DB Admin | Week 5 / Day 2 | Open |
| S3-DBA-02 | #138 | Job history validation (no duplicate effective dates) | DB Admin | Week 5 / Day 4 | Open |
| S3-DBA-03 | #139 | Link app_user.empno to employee | DB Admin | Week 5 / Day 5 | Open |
| S3-DBA-04 | #140 | Verify child-record delete checks for employee, department, job | DB Admin | Week 6 / Day 6 | Open |
| S3-DBA-05 | #141 | HR demo data | DB Admin | Week 6 / Day 7 | Open |
| S3-DBA-06 | #142 | Indexes and backup/restore script | DB Admin | Week 6 / Day 9 | Open |
| S3-DEV-01 | #129 | Department list and CRUD | Developer / UI/UX | Week 5 / Day 2 | Open |
| S3-DEV-02 | #130 | Job list and CRUD | Developer / UI/UX | Week 5 / Day 3 | Open |
| S3-DEV-03 | #131 | Employee list with search and filter | Developer / UI/UX | Week 5 / Day 4 | Open |
| S3-DEV-04 | #132 | Employee create and edit form | Developer / UI/UX | Week 5 / Day 5 | Open |
| S3-DEV-05 | #133 | Employee soft delete/restore and separation date | Developer / UI/UX | Week 6 / Day 6 | Open |
| S3-DEV-06 | #134 | Job history: add, edit and delete promotion or transfer (effective date, salary) | Developer / UI/UX | Week 6 / Day 7 | Open |
| S3-DEV-07 | #135 | Employee profile with job timeline | Developer / UI/UX | Week 6 / Day 8 | Open |
| S3-DEV-08 | #136 | Restrict job history and salary visibility with the View Job History right | Developer / UI/UX | Week 6 / Day 9 | Open |
| S3-SM-01 | #155 | Sprint 3 planning notes and board | Scrum Master | Week 5 / Day 1 | Open |
| S3-SM-02 | #156 | Re-prioritize any Sprint 2 carryover | Scrum Master | Week 5 / Day 3 | Open |
| S3-SM-03 | #157 | Mid-sprint check and impediment log | Scrum Master | Week 5 / Day 5 | Open |
| S3-SM-04 | #158 | Update velocity and Sprint 4 risk register | Scrum Master | Week 6 / Day 8 | Open |
| S3-SM-05 | #159 | Sprint 3 review and retrospective report | Scrum Master | Week 6 / Day 10 | Open |
| S3-TST-01 | #143 | Test cases: department and job | Tester | Week 5 / Day 3 | Open |
| S3-TST-02 | #144 | Test cases: employee | Tester | Week 5 / Day 5 | Open |
| S3-TST-03 | #145 | Job history tests (effective date, salary) | Tester | Week 6 / Day 7 | Open |
| S3-TST-04 | #146 | Salary visibility and HR per-right permission tests | Tester | Week 6 / Day 8 | Open |
| S3-TST-05 | #147 | Regression test of Sprints 1-2 | Tester | Week 6 / Day 9 | Open |
| S3-TST-06 | #148 | Bug reports and fix verification | Tester | Week 6 / Day 9 | Open |
| S3-UIX-01 | #150 | Wireframes: department and job screens | Developer / UI/UX | Week 5 / Day 2 | Open |
| S3-UIX-02 | #151 | Wireframes: employee and profile screens | Developer / UI/UX | Week 5 / Day 3 | Open |
| S3-UIX-03 | #152 | Job timeline component design | Developer / UI/UX | Week 5 / Day 4 | Open |
| S3-UIX-04 | #153 | Hi-fi mockups and handoff notes | Developer / UI/UX | Week 5 / Day 5 | Open |
| S3-UIX-05 | #154 | Usability review of built screens | Developer / UI/UX | Week 6 / Day 9 | Open |

## 5. Sprint Timeline and Checkpoints

| Sprint day | Week | Scrum Master checkpoint |
|---:|---:|---|
| Day 1 | Week 5 | Confirm sprint goal, scope, issue ownership, due days, and dependencies. |
| Day 3 | Week 5 | Check Sprint 2 carryover and reprioritize only if there are actual unfinished items. |
| Day 5 | Week 5 | Conduct the mid-sprint check and record blockers, owners, and follow-up actions. |
| Day 8 | Week 6 | Update velocity and Sprint 4 risk register using actual issue and PR progress. |
| Day 10 | Week 6 | Conduct Sprint 3 review and retrospective; document actual outcomes and improvement actions. |

## 6. Key Dependencies and Risks

| Dependency or risk | Scrum Master follow-up |
|---|---|
| Employee current-job and department views/queries support the HR screens. | Coordinate DB Admin and Developer before dependent screens are treated as ready. |
| Job history requires effective-date validation and accurate salary records. | Check that database rules and application behavior are aligned. |
| Employee records are linked to application users through app_user.empno. | Confirm the linkage requirement is understood before access-related work is finalized. |
| Employee, department, and job deletion rules may depend on child records. | Ensure delete checks are verified before soft-delete workflows are accepted. |
| Salary and job history are sensitive HR information. | Confirm the View Job History right is enforced and included in permission testing. |
| UI/UX and development work need coordination. | Track wireframe, mockup, handoff, and usability-review dependencies. |
| Testing depends on available HR data and completed features. | Coordinate demo data readiness with Developer and Tester. |

## 7. Definition of Done

A Sprint 3 task is considered done when:

- The deliverable matches its task description and acceptance expectations.
- Required checks or tests have been performed and evidence is recorded.
- The task is submitted through its own pull request.
- The pull request is reviewed and merged.
- The corresponding GitHub issue and task tracker are updated.
- Known limitations or unresolved bugs are documented.

The revised task plan states that each task is one planned PR and that “Merged” means done.

## 8. Scrum Master Working Notes

- Use the existing Sprint 3 GitHub issues; do not create duplicate task issues.
- Keep issue status aligned with actual progress.
- Record blockers with the affected task, responsible person, impact, and next action.
- Do not mark work complete based only on an open PR or verbal progress update; use the project’s merged definition of done.
- Record carryover only after checking the actual Sprint 2 issue/PR state.
- Calculate velocity from tasks actually completed (merged), not from planned task counts.

## 9. References

- HOPE Sprint Task Plan (revised), Sprint 3 rows.
- Project sprint roadmap: `docs/sprint-roadmap.md`.
- Sprint 3 GitHub issues: [Sprint 3 issue board](https://github.com/NievaKenneth/INITIATORS.JR/issues?q=is%3Aissue+is%3Aopen+label%3A%22Sprint+3%22).

**Planning status:** Initial Sprint 3 plan prepared. Progress, blockers, and completion status must be updated during the sprint based on actual team activity.
