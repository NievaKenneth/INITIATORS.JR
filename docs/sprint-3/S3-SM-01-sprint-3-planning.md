# Sprint 3 Planning Notes and Board

**Project:** INITIATORS HOPE INC. ERP  
**Sprint:** Sprint 3  
**Duration:** Weeks 5–6  
**Role:** Scrum Master  
**Task ID:** S3-SM-01

## 1. Sprint Goal

The goal of Sprint 3 is to develop the Human Resources module, focusing on department and job management, employee records, employee job history, and access permissions. The sprint also includes database preparation, UI/UX design, and testing to ensure that the new features work properly.

## 2. Sprint Scope

The following areas are included in Sprint 3:

- Department and job management.
- Employee list, search, and filtering.
- Employee creation, editing, soft delete, and restore.
- Employee profiles and job timelines.
- Job history for promotions and transfers.
- Effective date and salary validation.
- View Job History permission.
- Database views, queries, constraints, and indexes.
- HR demo data and backup/restore script.
- UI/UX wireframes, mockups, and usability review.
- HR testing, regression testing, and bug verification.

## 3. Team Assignments

| Role | Assigned Member |
|---|---|
| DB Admin | Kenneth Nieva |
| Developer | Witherbrand |
| UI/UX Designer | Witherbrand |
| Tester | Angelo |
| Scrum Master | JPF |

## 4. Sprint 3 Task Board

### Database Administration

| Task ID | Task | Assigned To | Due |
|---|---|---|---|
| S3-DBA-01 | Views/queries: employee current job and department | Kenneth Nieva | Week 5, Day 2 |
| S3-DBA-02 | Job history validation (no duplicate effective dates) | Kenneth Nieva | Week 5, Day 4 |
| S3-DBA-03 | Link app_user.empno to employee | Kenneth Nieva | Week 5, Day 5 |
| S3-DBA-04 | Verify child-record delete checks for employee, department, job | Kenneth Nieva | Week 6, Day 6 |
| S3-DBA-05 | HR demo data | Kenneth Nieva | Week 6, Day 7 |
| S3-DBA-06 | Indexes and backup/restore script | Kenneth Nieva | Week 6, Day 9 |

### Development

| Task ID | Task | Assigned To | Due |
|---|---|---|---|
| S3-DEV-01 | Department list and CRUD | Witherbrand | Week 5, Day 2 |
| S3-DEV-02 | Job list and CRUD | Witherbrand | Week 5, Day 3 |
| S3-DEV-03 | Employee list with search and filter | Witherbrand | Week 5, Day 4 |
| S3-DEV-04 | Employee create and edit form | Witherbrand | Week 5, Day 5 |
| S3-DEV-05 | Employee soft delete/restore and separation date | Witherbrand | Week 6, Day 6 |
| S3-DEV-06 | Job history: add, edit and delete promotion or transfer (effective date, salary) | Witherbrand | Week 6, Day 7 |
| S3-DEV-07 | Employee profile with job timeline | Witherbrand | Week 6, Day 8 |
| S3-DEV-08 | Restrict job history and salary visibility with the View Job History right | Witherbrand | Week 6, Day 9 |

### UI/UX Design

| Task ID | Task | Assigned To | Due |
|---|---|---|---|
| S3-UIX-01 | Wireframes: department and job screens | Witherbrand | Week 5, Day 2 |
| S3-UIX-02 | Wireframes: employee and profile screens | Witherbrand | Week 5, Day 3 |
| S3-UIX-03 | Job timeline component design | Witherbrand | Week 5, Day 4 |
| S3-UIX-04 | Hi-fi mockups and handoff notes | Witherbrand | Week 5, Day 5 |
| S3-UIX-05 | Usability review of built screens | Witherbrand | Week 6, Day 9 |

### Testing

| Task ID | Task | Assigned To | Due |
|---|---|---|---|
| S3-TST-01 | Test cases: department and job | Angelo | Week 5, Day 3 |
| S3-TST-02 | Test cases: employee | Angelo | Week 5, Day 5 |
| S3-TST-03 | Job history tests (effective date, salary) | Angelo | Week 6, Day 7 |
| S3-TST-04 | Salary visibility and HR per-right permission tests | Angelo | Week 6, Day 8 |
| S3-TST-05 | Regression test of Sprints 1–2 | Angelo | Week 6, Day 9 |
| S3-TST-06 | Bug reports and fix verification | Angelo | Week 6, Day 9 |

### Scrum Master

| Task ID | Task | Assigned To | Due |
|---|---|---|---|
| S3-SM-01 | Sprint 3 planning notes and board | JPF | Week 5, Day 1 |
| S3-SM-02 | Re-prioritize any Sprint 2 carryover | JPF | Week 5, Day 3 |
| S3-SM-03 | Mid-sprint check and impediment log | JPF | Week 5, Day 5 |
| S3-SM-04 | Update velocity and Sprint 4 risk register | JPF | Week 6, Day 8 |
| S3-SM-05 | Sprint 3 review and retrospective report | JPF | Week 6, Day 10 |

## 5. Sprint Checkpoints

- **Day 1:** Confirm the Sprint 3 goal, task assignments, and work priorities.
- **Day 3:** Review Sprint 2 carryover and adjust priorities if necessary.
- **Day 5:** Check team progress and record any blockers or concerns.
- **Day 8:** Update sprint velocity and identify possible risks for Sprint 4.
- **Day 10:** Conduct the Sprint 3 review and retrospective.

## 6. Risks and Dependencies

- Database preparation must support the employee and job-related features.
- Employee job history must follow the correct effective-date rules.
- Employee records must be properly connected to application users.
- Delete restrictions must be checked before implementing related workflows.
- Salary and job history information must have proper access restrictions.
- Development and UI/UX tasks must be coordinated.
- Testing requires the necessary HR data and completed features.

## 7. Definition of Done

A task can be considered completed when:

- The required work has been implemented.
- The output has been checked or tested.
- Supporting evidence or documentation is available.
- A pull request has been submitted.
- The pull request has been reviewed and merged.
- The related GitHub issue has been updated.

## 8. Scrum Master Responsibilities

The Scrum Master will:

- Monitor the progress of Sprint 3 tasks.
- Check whether assigned members are following the planned schedule.
- Record blockers and coordinate with the responsible members.
- Review unfinished Sprint 2 tasks for possible carryover.
- Update the sprint board based on actual progress.
- Prepare the Sprint 3 review and retrospective.

## 9. Conclusion

This planning document provides the initial task organization and schedule for Sprint 3. It serves as a reference for the team throughout the sprint. Task progress, blockers, and completion status should be updated based on actual team activities.
