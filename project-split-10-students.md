# Project Split — 10 Students

## Nodejs (Backend)
## Reactjs (Frontend)
## Electron

## Nexus: University Establishment Management App

Each student is responsible for studying, understanding, and being able to explain their assigned files in detail — including every function, variable, import, and rendering path. The goal is that each student can re-implement their part from memory.

---

## Student 1 — Electron Shell & Relay Server
## Hussein Elzayat

**Files to study and memorize:**
| File | Lines | Purpose |
|---|---|---|
| `package.json` | 36 | All dependencies, scripts (start, relay, build), project metadata |
| `public/index.html` | 14 | HTML entry point, CSP headers, favicon links, root div |
| `src/index.js` | 6 | React DOM render entry |
| `src/main/main.js` | 61 | Electron BrowserWindow: frameless, 1200x800, min 900x650, dark bg, icon, IPC for min/max/close AND `get-local-ip` handler |
| `src/main/preload.js` | 8 | contextBridge: window.electronAPI with minimize/maximize/close, isElectron flag, `getLocalIP()` |
| `src/main/relay-server.js` | 187 | WebSocket server on port 9876, binds to `0.0.0.0`, prints LAN IPs on startup. Maps of host/guest connections. Message routing. Host data persistence to `data/{code}.json`. Disconnect handling (HOST_SHUTDOWN, GUEST_LEAVE). |

**Key changes to know:**
- `relay-server.js` added `host: '0.0.0.0'` so other machines on the LAN can connect
- `relay-server.js` detects and prints LAN IPv4 addresses on startup
- `main.js` added `get-local-ip` IPC handler using `os.networkInterfaces()` — prefers private ranges (`192.168.x.x`, `10.x.x.x`, `172.16-31.x.x`) over VPN/tunnel adapters
- `main.js` BrowserWindow has `icon: iconPath` pointing to `public/favicon.ico`
- `index.html` CSP `connect-src` changed from `ws://localhost:9876` to `ws: wss:` to allow connections to any LAN IP
- `index.html` added `<link>` tags for SVG and ICO favicons

**Core concepts to master:**
- WebSocket server lifecycle (connection, message, close)
- Electron main vs renderer process separation
- Context isolation and preload scripts
- How the relay routes messages between host and guests using `Map<code, Set<ws>>`
- How host data is saved/loaded via SAVE_HOST_DATA / LOAD_HOST_DATA
- LAN IP detection with `os.networkInterfaces()` and private range filtering
- CSP `connect-src` policy and its impact on WebSocket connections

---

## Student 2 — Shared Utilities & Persistence Layer
## Mohamed Aboheiba


**Files to study and memorize:**
| File | Lines | Purpose |
|---|---|---|
| `src/shared/utils.js` | 89 | `generateEstablishmentCode()` (6-char uppercase, ambiguous chars removed), `generateUserCode(name, contact, grade)` (JOH-4821 format), `MSG` enum (34 message type constants defining the entire protocol), `ROLES` (HOST/STUDENT/TEACHER/MANAGER), `formatTime()` |
| `src/shared/RelayClient.js` | 86 | WebSocket client: connect to configurable URL (default `ws://localhost:9876`), register as host/guest, message queueing until connected, auto-reconnect (2s), `on()/off()` event listener manager |
| `src/shared/storage.js` | 64 | Generic localStorage wrapper (`nexus:` prefix), exports `get/set/remove/list/keys/exists`, dispatches StorageEvents |
| `src/shared/EstablishmentStore.js` | 65 | Persistence manager (`establishment:` prefix), methods: `save/load/delete/listAll/exists`, stores users/logs/messages/guestSessions/teacherSubjects/enrollments/readStates/quizSubmissions/sheetSubmissions |

**Key changes to know:**
- `RelayClient.js` `connect(role, establishmentCode, relayUrl)` — now accepts optional `relayUrl` parameter instead of hardcoded `ws://localhost:9876`

**Core concepts to master:**
- The MSG protocol — all 34 message types and their direction (host→guest, guest→host, broadcast)
- Code generation algorithms (establishment code + user code)
- WebSocket message lifecycle: connect → register → join → communicate → disconnect
- localStorage namespacing and the storage event system
- How establishment data is serialized/deserialized for persistence

---

## Student 3 — Renderer Core: Host Server
## Mohamed Saleh


**Files to study and memorize:**
| File | Lines | Purpose |
|---|---|---|
| `src/renderer/hostServer.js` | 1241 | Singleton `HostServer` class extending `EventTarget`. The entire host-side business logic. |

**Key changes to know:**
- On `start()`, detects local LAN IP via `window.electronAPI.getLocalIP()` and stores in `this.localIP`
- `handleToggleSubject(entry, doEnroll)` now takes an explicit boolean — the Available card passes `true` (enroll), the Enrolled card passes `false` (unenroll) — avoids misdirection from `_id` mismatches
- `addUser(userInfo, role)` — now accepts optional `role` param (default `'student'`), sets it on the user object
- `promoteGrade(userCode)` — new method: parses current grade number (e.g. `Grade 2`), increments if < 5, emits `users_updated`, saves

**Key sections to memorize:**
- Constructor: initializes RelayClient, registers message handlers (REGISTER_HOST, GUEST_JOIN, GUEST_LEAVE, HOST_MESSAGE, etc.)
- `_getUserList()` — builds user array with enrolledIds
- `_flattenSubjects()` — flattens teacher subjects with schedule slots, uses stable `_id` format
- `_broadcastAllSubjects()` — sends subjects to all guests
- `_broadcastGuestList()` — sends MSG.GUEST_LIST_UPDATE + MSG.USERS_LIST
- `start(name)` — registers with relay, loads from store, detects local IP
- Guest JOIN flow: validate code, check duplicates, enroll, send full state
- Subject management: `setTeacherSubjects(teacherCode, subjects)` — save, cleanup stale submissions, recalculate grades, broadcast, notify changes
- Message broadcasting: `HOST_MESSAGE` handler routes to specific subject or general
- Mute/unmute/role management
- Quiz submission: `QUIZ_SUBMIT` — duplicate detection, server-side scoring, practical grade recalculation
- Sheet submission: `SHEET_SUBMIT` / `SHEET_GRADE` — file upload, manual grading, coursework recalculation
- Grade management: `_updatePracticalGrade()` (capped at 15), `_updateCourseworkGrade()` (capped at 25), `_sendFullGradesToStudent()`
- `_cleanupStaleSubmissions()` — removes submissions for deleted tasks/sheets
- `_notifyScheduleChanges()` — detects changes in schedule/quiz/sheets/materials and sends targeted notifications; skips when only grades changed
- `_save()` — debounced persistence via relay's SAVE_HOST_DATA
- Logging: `_addLog()` feeds the activity log

**Core concepts to master:**
- How hostServer.js acts as the authoritative state machine for the entire app
- The event-driven architecture via EventTarget
- How every guest action is validated server-side (quiz scoring, mute checks, enrollment limits)
- Grade calculation pipeline: quiz submission → practical grade → GRADES_SYNC to student
- The subject data model: `{ schedule, books, quiz, sheets, grades, permissions }`
- Stable `_id` generation for flattened schedule entries — critical for enrollment consistency

---

## Student 4 — Renderer Core: Guest Client + App Root
## Ahmed Abdelaziz


**Files to study and memorize:**
| File | Lines | Purpose |
|---|---|---|
| `src/renderer/guestClient.js` | 346 | Singleton `GuestClient` class extending `EventTarget`. All guest-side state management and communication. |
| `src/renderer/App.js` | 55 | Root React component: view state machine (landing → host-setup/host-dashboard/guest-join/guest-dashboard), navigation via `go()`, reopens saved establishments |

**Key changes to know:**
- `connect(establishmentCode, userCode, relayUrl)` — now accepts optional `relayUrl` parameter, passes it to `RelayClient.connect()`

**Key guestClient.js sections to memorize:**
- Properties: messages, mutedUntil, role, connected, subjects, allSubjects, enrolledIds, readStates, existingSubmissions, existingSheetSubmissions, practicalGrades, courseworkGrades, subjectGrades, usersList, quizSubmissionsBySubject, sheetSubmissionsBySubject
- `connect(establishmentCode, userCode, relayUrl)` — creates RelayClient with optional URL, sends REGISTER_GUEST, sends JOIN_REQUEST
- `sendMessage(text, subjectId)` — sends MSG.GUEST_MESSAGE
- `sendSubjects(subjects)` — teacher sends subject updates via MSG.UPDATE_SUBJECTS
- `enrollSubject(entryId)` / `unenrollSubject(entryId)` — student enrollment
- `sendQuizSubmission(subjectId, taskId, answers, score, total)` — quiz submit via MSG.QUIZ_SUBMIT
- `sendSheetSubmission(subjectId, sheetId, fileUrl, fileName)` — sheet upload via MSG.SHEET_SUBMIT
- `sendSheetGrade(subjectId, sheetId, studentCode, grade, maxGrade)` — teacher grades a sheet via MSG.SHEET_GRADE
- Message handling (`_handleMessage`): processes all 34 MSG types — JOIN_ACCEPTED, JOIN_REJECTED, HOST_BROADCAST, HOST_MESSAGE, SUBJECTS_SYNC, QUIZ_SUBMIT_RESULT, PRACTICAL_GRADE_UPDATE, COURSEWORK_GRADE_UPDATE, GRADES_SYNC, USERS_LIST, GUEST_LIST_UPDATE, NOTIFICATION, etc.

**Core concepts to master:**
- The guest client as a state mirror of the host server
- How messages are received and dispatched via the MSG protocol
- The reconnection logic and state cleanup on disconnect
- How quiz/sheet submissions are sent and acknowledged
- How grade syncs update the local subjectGrades map

---

## Student 5 — Pages: Landing, Host Setup, Guest Join
## Mohamed Asar


**Files to study and memorize:**
| File | Lines | Purpose |
|---|---|---|
| `src/pages/LandingPage.js` | 165 | Initial screen: two role cards (Host / Guest), polls EstablishmentStore.listAll() every 2s to show saved establishments sidebar with "Reopen" button, animated gradient background, SVG layers icon |
| `src/pages/HostSetupPage.js` | 114 | Establishment name input, validation, calls hostServer.start(name), 600ms delay, navigates to dashboard, "What happens next" info box |
| `src/pages/GuestJoinPage.js` | 177 | Three inputs (Establishment Code + User Code + Host Server IP), auto-uppercase formatting, host-running indicator, connect/error event listeners, saves/restores last-used codes and server IP to localStorage, "How to connect" info box |

**Key changes to know:**
- `GuestJoinPage.js` added "Host Server IP" input field — users type the host computer's LAN IP to connect to the relay server
- `GuestJoinPage.js` passes `ws://{serverIP}:9876` as `relayUrl` to `guestClient.connect()`
- `GuestJoinPage.js` saves/restores server IP from localStorage key `guest:lastServerIP`
- `GuestJoinPage.js` "How to connect" section updated to mention the IP address

**Core concepts to master:**
- The app's view navigation flow via App.js `go()` helper
- How saved establishments are detected and reopened
- How hostServer.start() initializes the server and relay connection
- The guest join flow: code entry → IP entry → validation → JOIN_REQUEST → JOIN_ACCEPTED/JOIN_REJECTED
- The new relay URL flow: guest connects to `ws://<host-lan-ip>:9876` instead of localhost
- Error state handling for connection failures and rejections
- localStorage for last-used codes and server IP

---

## Student 6 — Host Dashboard
## Seliman Saed


**Files to study and memorize:**
| File | Lines | Purpose |
|---|---|---|
| `src/pages/HostDashboard.js` | 866 | The entire host command center |

**Key changes to know:**
- Added "Your IP Address" section in the left sidebar with a copy-to-clipboard button — shows the detected LAN IP from `hostServer.localIP` so the host can tell guests what IP to connect to

**Key UI sections to memorize:**
- Layout: left sidebar (live status, establishment code/copy, YOUR IP ADDRESS/copy, nav, shutdown) + main panel
- **Home tab:** stat cards (online, total users, messages, logs), recent messages list, recent activity feed
- **Messages tab:** chat interface with subject-based channel tabs, unread badges, "NEW" divider, host broadcast bubbles (gold centered), guest messages with remove (X) button
- **Users tab (`UsersTab`):** categorized lists: Online Teachers / Online Students / Offline Teachers / Offline Students. User cards with name/contact/grade/userCode/role badge/status dot. Controls: copy code, promote grade (students only), change role dropdown, mute (with minutes), kick, remove. **AddUserPanel:** generates codes, Teacher/Student toggle, grade dropdown (0–5 for students only), success display with copy (shows Role for teachers)
- **Activity Log tab (`LogsTab`):** real-time event stream with icon-coded entries (join=green, leave=warn, broadcast=gold, message=gray, moderation=gold)
- Functions: `handleShutdown()`, `switchToGuest()`, user CRUD operations, mute/unmute

**Core concepts to master:**
- The complete host UI layout and all interactive controls
- How user management works: add, role change, mute, kick, remove
- How the host's message view differs from the guest's (X button to remove messages)
- The UsersTab's role-based grouping logic (teacher vs student)
- How AddUserPanel generates codes via `generateUserCode()`

---

## Student 7 — Guest Dashboard & Message Components
## Maher


**Files to study and memorize:**
| File | Lines | Purpose |
|---|---|---|
| `src/pages/GuestDashboard.js` | 574 | Guest main view with bottom nav (Home/Messages/Users + Teaching/Subjects) |
| `src/messages/MessageBubble.js` | 89 | Three message styles: system (centered, muted gold), host broadcast (gold bordered, "HOST BROADCAST" label), guest messages (left for others, right+green for self) |
| `src/messages/MessageInput.js` | 33 | Chat input bar with Send button, Enter-to-send, disabled when muted |
| `src/messages/MessageList.js` | 69 | Scrollable message list, auto-scroll on new messages, "NEW" divider at unread boundary, highlightMsgId support with 4s glow animation |
| `src/components/NotificationToast.js` | 50 | Fixed toast notification, auto-dismiss after 5s, clickable to navigate, slide-in animation |

**Key GuestDashboard sections to memorize:**
- Top bar: connected badge, leave button
- Bottom nav: Home / Messages / Users / Teaching-or-Subjects
- **Home tab:** welcome message, stat cards (online, total users, unread count), recent messages (clickable → scroll to + highlight in chat), latest notification
- **Messages tab:** chat channel tabs (General + per-subject), permissions badges (muted/teacherOnly/cooldown), muted user info bar, filtered message list + input
- **Users tab:** grouped by online/offline, then teachers/students, name + grade + status dot
- `markAsRead(chatId)` / `scheduleMarkRead(chatId)` — 5s debounced read marking
- `handleSend(text)` — sends message via guestClient.sendMessage()
- `handleNotificationClick(n)` — navigates to schedule on notification click
- Auto-clear unread when leaving messages tab (useEffect on `tab`)

**Core concepts to master:**
- The guest's three-tab navigation structure and its role-dependent variation (Teaching vs Subjects)
- Chat messaging flow: input → send → server broadcast → receive → render
- The read-tracking system: unreadCounts, scheduleMarkRead, markAsRead, "NEW" divider
- How clicking a home message navigates to the correct chat with scroll+highlight
- MessageBubble's three rendering modes and the `isSelf` alignment logic

---

## Student 8 — Teaching Subject Tab (Part 1: List View + Subject Manage)
## Sami


**Files to study and memorize:**
| File | Lines | Purpose |
|---|---|---|
| `src/pages/TeachingSubjectTab.js` | 1464 (lines 1–732) | Teacher's subject management — list view, detail view header, Subject Manage tab (Student Manage + Schedule Manage) |

**Key changes to know:**
- ScheduleGrid cells now show formatted time range (`fmtTimeAMPM(startTime)-fmtTimeAMPM(endTime)`) below the subject name

**Key sections to memorize (lines 1–732):**
- State variables: subjects, editSubj, saved, detailTab, manageTab, materialsTab, tasksTab, and all the form states (pendingWorkbookFile, pendingTextbookFile, etc.)
- `handleSave(customSubjects)` — sends subjects via guestClient.sendSubjects()
- `openNewSubject()` — creates a blank subject with defaults (one schedule slot, empty quiz/sheets/grades)
- `openSubjectDetail(s)` — deep-copies a subject into editSubj, loads quiz/sheet submissions
- `deleteSubject(id)` — remove + save
- `saveDetail()` — saves current editSubj, updates subjects array, calls handleSave; does NOT exit detail view
- `updateSubjField(field, value)` — generic field updater
- `updateScheduleEntry(idx, field, value)` — schedule entry updater
- `addScheduleEntry()` / `removeScheduleEntry(i)` — schedule CRUD
- Quiz task CRUD: `handleAddTask()`, `handleRemoveTask(taskId)`, `handleAddQuizQuestion()`, `handleRemoveQuizQuestion()`, `handleSetCorrectOption()`
- Read file handlers: `readFileAsDataURL()`, `handleAddWorkbook()`, `handleAddTextbook()`, `handleAddAdditionalPdf()`, `removeWorkbook()`, `removeTextbook()`, `replaceAdditionalPdf()`
- **List view:** subject cards with name, slot count, book count, remove button. Weekly timetable grid with current-time line.
- **Detail view header:** back button, inline name input, save button (disabled when clean via `isDirty`/`savedSubjectRef`)
- **Subject Manage > Student Manage:** enrolled students list with quiz results panel (expandable, shows correct/incorrect per question), sheet submissions panel (expandable, shows grade/file), grade book table (practical + coursework auto, oralExam + midterm + finalExam editable)
- **Subject Manage > Schedule Manage:** grade/year input, schedule entries (day select, time inputs, place, remove), chat permissions (allowChat, teacherOnlyChat, messageCooldown)

**Core concepts to master:**
- The subject data model: `{ _id, name, grade, schedule: [{day,startTime,endTime,place}], permissions, books, quiz: {tasks: [{id,title,timer,expiresAt,questions}]}, sheets, grades }`
- The two-level tab navigation: detailTab (manage/materials/tasks) + sub-tabs (students/schedule, course/supplementary, quiz/sheets)
- How grade editing works: inline input on double-click, commitGrade function, saves via handleSave
- How `isDirty` tracking works via `savedSubjectRef` and JSON comparison

---

## Student 9 — Teaching Subject Tab (Part 2: Materials + Tasks + Grade Table)
## Elrefaey


**Files to study and memorize:**
| File | Lines | Purpose |
|---|---|---|
| `src/pages/TeachingSubjectTab.js` | 1464 (lines 733–1464 + components) | Teacher's subject management — Materials tab, Subject Tasks tab, grade table rendering, all supporting functions |
| `src/components/Icon.js` | 55 | SVG icon component with 20 named icons, used throughout the app |

**Key sections to memorize (lines 733–1464):**
- **Materials > Course Materials:** table with Type/File/Actions columns (160px wide, centered). Workbook row (Change/Upload + Remove buttons), Textbook row (Change/Upload + Remove buttons). File input refs, pending file states, confirm (✓) buttons
- **Materials > Supplementary PDFs:** list of uploaded PDFs with Change/Remove buttons per row, Browse button row always visible at bottom, `pdfFileInputRefs` for per-row file inputs
- **Subject Tasks > Quiz:** Add Task form (title, timer, expiration), task list with expandable questions, Add Question form (question text, multiple-choice options with correct answer radio, points), Remove Task button. Total points cap at 15 with `calcUsedQuizPoints()`
- **Subject Tasks > Sheets:** Add Sheet form (title, instructions, maxGrade, deadline, file upload), sheet list with title/instructions/maxGrade/deadline/fileName display, Remove button. Total maxGrade cap at 25
- **Grade table (in Student Manage > student expand):** grade fields (practical, oralExam, coursework, midterm, finalExam) with labels, max values, auto/manual indicators. Inline editing for manual fields (onDoubleClick → input → onBlur commit). Practical/coursework shown in accent3 color with (auto) label. `commitGrade()` function flow. Missing grades display `0/${maxVal}`.
- **ScheduleGrid (last section of file):** weekly timetable grid with current-time red line, day columns, hour rows, subject cards with name, time range, and place
- Functions: `calcUsedQuizPoints()`, `handleAddTask()`, `handleRemoveTask()`, `handleAddQuizQuestion()`, `handleRemoveQuizQuestion()`, `handleSetCorrectOption()`, all sheet CRUD helpers
- PdfOverlay integration for viewing sheet files
- The `savedSubjectRef` and `isDirty` computation

**Core concepts to master:**
- How the Materials tab renders two sub-views (Course / Supplementary) with file upload flows
- How quiz tasks are structured: tasks → questions → options → correct answer
- The per-student expandable grade panel and inline grade editing
- How auto-grades (practical, coursework) are displayed differently from manual grades
- The relationship between this file and hostServer.js for grade persistence
- All 20 icon names and their corresponding SVG components in `Icon.js`

---

## Student 10 — Student Schedule Tab
## Adel


**Files to study and memorize:**
| File | Lines | Purpose |
|---|---|---|
| `src/pages/StudentScheduleTab.js` | 1051 | Student's enrollment, schedule viewing, and study workspace |

**Key changes to know:**
- Added `fmtTimeAMPM()` helper function for formatting "09:00" → "9:00 AM"
- ScheduleGrid cells now show formatted time range (`fmtTimeAMPM(startTime)-fmtTimeAMPM(endTime)`) so students can see the exact time in each timetable cell
- Available and Enrolled subject cards now show schedule info: day, time range, and place (e.g., `Tue 9:00 AM - 10:00 AM · Room 101`)

**Key sections to memorize:**
- State: subjects, allSubjects, enrolledIds, detailSubj, mainTab/manageTab/materialsTab/tasksTab selection states
- `timeToDecimal(t)` — converts "HH:MM" string to decimal hours
- `fmtTimeAMPM(t)` — converts "HH:MM" string to "H:MM AM/PM" format
- `fmtAMPM(h)` — converts hour number to "H:00 AM/PM" format
- `handleToggleSubject(entry)` — enrolls/unenrolls ALL schedule slots for a subject by `subjectId`
- **Main grid view:** two card grids: "Available Subjects" and "Enrolled Subjects". Cards show avatar initial, teacher name, day/time/place, subject name, grade/year. Enroll (+)/Unenroll (X) buttons.
- **ScheduleGrid:** weekly timetable with 7 day columns, 24 hour rows, current-time red line, subject cards showing name, time range, and place
- **Subject detail view (when clicking an enrolled subject):**
  - Three top-level tabs: Subject Manage / Materials / Subject Tasks (with icons: user/books/clipboard)
  - **Subject Manage > My Grades:** grade table with 5 categories, auto-calculated fields in accent3, missing grades show `0/max`
  - **Subject Manage > Schedule:** read-only timetable grid for the subject
  - **Materials > Course Materials:** download links for workbook + textbook PDFs
  - **Materials > Supplementary PDFs:** download list of additional PDFs
  - **Subject Tasks > Quiz:** interactive quiz-taking with timer countdown, auto-submit on expiry, results with green/red highlighting
  - **Subject Tasks > Sheets:** sheet download, deadline display, file upload/submission, graded results
- Event listeners: `all_subjects_updated`, `enrollment_updated`, `grades_synced`, `practical_grade_updated`, `coursework_grade_updated`
- `submitQuiz()` / `handleSheetSubmit()` — sends quiz/sheet submissions to server

**Core concepts to master:**
- How the student discovers and enrolls in subjects — toggle enrolls/unenrolls all schedule slots of a subject simultaneously
- The reactive grade display: subjectGrades via GRADES_SYNC, practicalGrade via PRACTICAL_GRADE_UPDATE, coursework via COURSEWORK_GRADE_UPDATE
- The quiz-taking flow: fetch questions → start timer → select answers → submit → see results
- Timer logic: countdown per task, auto-submit on expiry
- How sheet submission works: download PDF → complete → upload → teacher grades → see grade
- The two-level tab hierarchy in subject detail view: main tabs (manage/materials/tasks) + sub-tabs under manage (grades/schedule)
- ScheduleGrid rendering: entries placed by `e.day` (0-6) and `Math.floor(e.start)` (integer hour)

---

## Summary: Dependencies Between Students

```
Student 1 (Electron + Relay) → provides the platform for everyone

Student 2 (Shared Utils + Persistence) → provides MSG/Role constants, codes, storage for everyone

Student 3 (Host Server) → depends on Student 2, provides the server-side API
                                    ↓
Student 4 (Guest Client + App) → depends on Student 2 + Student 3
         ↓
Student 7 (Guest Dashboard + Messages) → depends on Student 4
         ↓
Student 10 (Student Schedule) → depends on Student 4 + Student 7

Student 6 (Host Dashboard) → depends on Student 3

Student 8 + 9 (Teaching Subject Tab) → depends on Student 3 + Student 4

Student 5 (Landing/Setup/Join) → depends on Student 2 + Student 3 + Student 4
```

**Study groups** (students who share files or have tightly coupled code should study together):
- **Students 1+2** — Relay server ↔ RelayClient protocol; understand the full WebSocket message lifecycle together
- **Students 3+4** — HostServer ↔ GuestClient message pairs; study the JOIN, SUBJECTS_SYNC, GRADES_SYNC, ENROLLMENT_SYNC flows together
- **Students 8+9** — They split a single file (TeachingSubjectTab.js); they MUST study together to understand the complete component
- **Students 6+7** — HostDashboard ↔ GuestDashboard message flow (UsersTab, Messages tab)
- **Students 4+10** — GuestClient ↔ StudentScheduleTab data flow; how `allSubjects`, `enrolledIds`, and grades sync to the student UI

Each student should study their files until they can explain every line, every import, every state variable, every function parameter, and every rendered HTML element. The goal is complete memorization of their assigned portion.

---

## Public Assets (not assigned to any single student)
| File | Purpose |
|---|---|
| `public/icon.svg` | App icon SVG (layers symbol) used by LandingPage inline |
| `public/favicon.ico` | Windows Electron app icon, multi-size (16, 32, 48, 64, 256) |
| `public/icon-256.png` | 256x256 PNG rasterization of the app icon |



Ahmed Mohamed
Maher
Sami
Adel
Mohamed Seliman
Mohamed Asar
Mohamed Saleh
Mohamed Aboheiba
Hussein Elzayat

Ahmed Abdelaziz


