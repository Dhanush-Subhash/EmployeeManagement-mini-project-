# FlowPilot - Work and HR Planner

A browser-based workplace app. Admins build workflow flowcharts and assign steps. Employees see what to do next and receive notifications for assignments and newly unlocked work. Managers and HR receive notifications when employees start or complete work. HR features cover employees, leave, attendance, payroll, and performance reviews.

## Run it

1. Unzip the folder and open `index.html` in Chrome, Edge, or Firefox.
2. Login needs a secure context. If login fails, serve the folder instead:
   `python -m http.server 8000` and open http://localhost:8000

Demo logins: admin / admin123, hr / hr12345, manager / mgr12345, ravi / ravi123

## Roles

| Feature | Admin | HR | Manager | Employee |
|---|---|---|---|---|
| Dashboard | team | team | team | own |
| Flowchart planner | yes | no | yes | no |
| Tasks | all | all | all | own |
| Employees and payroll | yes | no | no | no |
| Leave and attendance | approve all | approve all | approve reports | own |
| Performance reviews | all | all | write for reports | read own |
| My Profile and payslip | yes | yes | yes | yes |

## Files

```
index.html          login screen, sidebar, and script order
css/style.css       orange, white and black theme with outlined shapes
css/features.css    login and form styles
js/store.js         data, saving, seed data, workflow rules
js/shapes.js        flowchart symbols
js/auth.js          login, logout, role permissions
js/flow.js          flowchart planner
js/tasks.js         task queue
js/notifications.js user notification inbox and work updates
js/dashboard.js     progress dashboard
js/people.js        employees, payroll, payslips, My Profile
js/leave.js         attendance, leave requests, approvals
js/review.js        performance reviews
js/app.js           router and boot
```

## Data and limits

Everything is saved in the browser's local storage. Passwords are stored as salted SHA-256 hashes. That is adequate for a demo, but a real HR system must check logins and enforce permissions on a server.

## Planned next

Activity feed on the dashboard, reports with charts and CSV export, job history on profiles, tax and allowance settings screen, and the central server with per-user sync.
