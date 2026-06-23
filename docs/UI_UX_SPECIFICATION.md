# MfgCal RFQ Tracker — UI/UX Specification v1.0

## Design System

### Colors (Dark Theme)
```
--bg-page:          #0a0a0f
--bg-card:          #1a1a2e
--bg-elevated:      #12121f
--bg-hover:         rgba(255,255,255,0.05)
--border:           #2a2a3e
--border-hover:     #3a3a5e
--text:             #f4f4f5
--text-muted:       #a1a1aa
--primary:          #6366f1
--primary-hover:    #4f46e5
--success:          #22c55e
--warning:          #eab308
--danger:           #ef4444
--orange:           #f97316
--cyan:             #06b6d4
--purple:           #a855f7
```

### Typography
```
--font:             Inter, system-ui, sans-serif
--text-xs:          11px
--text-sm:          13px
--text-base:        14px
--text-lg:          16px
--text-xl:          20px
--text-2xl:         24px
--heading-1:        28px / bold
--heading-2:        20px / semibold
```

### Spacing
```
--space-1:  4px    --space-2:  8px    --space-3:  12px
--space-4:  16px   --space-5:  20px   --space-6:  24px
--space-8:  32px   --space-10: 40px   --space-12: 48px
```

### Border Radius
```
--radius-sm:  6px
--radius-md:  8px
--radius-lg:  12px
--radius-xl:  16px
```

---

## 1. Page Hierarchy

```
/workspace/
├── / (Dashboard)
├── /rfqs (RFQ List — primary screen)
│   ├── /rfqs/new (Create RFQ — BD only)
│   └── /rfqs/:id (RFQ Detail — 7 tabs)
├── /customers
│   └── /customers/:id
├── /tasks (My Tasks — department view)
│   └── /tasks/:id (Task Detail)
├── /notifications
├── /reports
└── /settings
```

---

## 2. Navigation Flow

```
┌─────────────────────────────────────────────────────────┐
│  SIDEBAR (Desktop) / Bottom Bar (Mobile)                │
│                                                          │
│  [Dashboard]  [RFQs]  [Customers]  [Tasks]              │
│  [Notifications]  [Reports]  [Settings]                  │
└─────────────────────────────────────────────────────────┘

Max 2 clicks to any entity:
  Dashboard → RFQ Detail = 1 click (from recent RFQs widget)
  RFQ List → Task Detail = 2 clicks (RFQ → Tab 2 → Task)
  Dashboard → Customer = 1 click (from customer widget)
```

---

## 3. Wireframes

### 3.1 Dashboard (Desktop)

```
┌──────────────────────────────────────────────────────────────────┐
│ SIDEBAR │ HEADER: MfgCal • Search • Notifications(3) • User    │
├─────────┼────────────────────────────────────────────────────────┤
│ ■ Dash  │ ┌─────┐ ┌─────┐ ┌─────┐ ┌─────┐ ┌─────┐ ┌─────┐   │
│ □ RFQs  │ │My   │ │My   │ │Over-│ │Due  │ │Pend │ │Rev  │   │
│ □ Cust  │ │RFQs │ │Tasks│ │due  │ │Week │ │Appr │ │Pend │   │
│ □ Tasks │ │ 12  │ │ 5   │ │ 3   │ │ 7   │ │ 2   │ │ 1   │   │
│ □ Notif │ └─────┘ └─────┘ └─────┘ └─────┘ └─────┘ └─────┘   │
│ □ Rpts  │                                                       │
│ □ Sett  │ ┌─────────────────────────┐ ┌────────────────────┐   │
│          │ │ RECENT RFQS             │ │ MY OVERDUE TASKS   │   │
│          │ │ RFQ-2026-06-0001  ● H   │ │ Mfg Review  2d ov │   │
│          │ │ RFQ-2026-06-0002  ● C   │ │ Tool Rev    1d ov │   │
│          │ │ RFQ-2026-06-0003  ● N   │ │                    │   │
│          │ └─────────────────────────┘ └────────────────────┘   │
│          │                                                       │
│          │ ┌─────────────────────────┐ ┌────────────────────┐   │
│          │ │ PIPELINE BY STAGE       │ │ ACTIVITY FEED      │   │
│          │ │ ████████░░  Received 5  │ │ Priya created RFQ  │   │
│          │ │ ██████░░░░  Review   3  │ │ Suresh completed   │   │
│          │ │ ████░░░░░░  Pricing  2  │ │ Mgmt approved      │   │
│          │ └─────────────────────────┘ └────────────────────┘   │
└─────────┴────────────────────────────────────────────────────────┘
```

### 3.2 RFQ List (Desktop)

```
┌──────────────────────────────────────────────────────────────────┐
│ SIDEBAR │ RFQ Pipeline                            [+ Create RFQ] │
├─────────┼────────────────────────────────────────────────────────┤
│          │ KPI STRIP                                              │
│          │ ┌────┐┌────┐┌────┐┌────┐┌────┐┌────┐┌────┐┌────┐┌──┐│
│          │ │Tot ││Open││Tdy ││Week││Over││Won ││Lost││Pipe││Age││
│          │ │142 ││ 38 ││ 5  ││ 12 ││ 8  ││ 67 ││ 23 ││₹4Cr││14d││
│          │ └────┘└────┘└────┘└────┘└────┘└────┘└────┘└────┘└──┘│
│          │                                                       │
│          │ FILTERS                                               │
│          │ [Search_____][Customer▼][Status▼][Priority▼][More▼]   │
│          │                                                       │
│          │ TABLE                                                  │
│          │ ┌────────────────────────────────────────────────────┐│
│          │ │RFQ#      │Cust   │Part#   │Stage    │Age│Due │Pr│₹││
│          │ ├──────────┼───────┼────────┼─────────┼───┼────┼──┼─┤│
│          │ │0001      │Tata   │BRK-4521│Par.Rev  │9d │Jun25│H │4.5L│
│          │ │0002      │Maruti │HNG-7832│Pricing  │7d │Jun28│C │8.2L│
│          │ │0003      │M&M    │XMB-1123│Developm │4d │Jul05│N │1.2Cr│
│          │ │0004      │Bajaj  │CVR-9045│Qt.Sent  │14d│Jun20│H │5.6L│
│          │ │0005      │Bosch  │HSK-3301│Won ✓    │18d│Jun18│N │3.2L│
│          │ └────────────────────────────────────────────────────┘│
│          │                                                       │
│          │ Showing 1-20 of 142  [< Prev] [Next >]  [10▼] per pg │
└─────────┴────────────────────────────────────────────────────────┘
```

### 3.3 RFQ Detail (Desktop)

```
┌──────────────────────────────────────────────────────────────────┐
│ SIDEBAR │ ← Back │ RFQ-2026-06-0001 • Tata Motors • Bracket LH │
├─────────┼────────────────────────────────────────────────────────┤
│          │ HEADER                                                 │
│          │ ┌────────────────────────────────────────────────────┐│
│          │ │ RFQ-2026-06-0001          [Parallel Review] [HIGH] ││
│          │ │ Tata Motors • Front Bumper Bracket LH               ││
│          │ │ Owner: Priya Sharma    Rev: L1    Age: 9 days       ││
│          │ └────────────────────────────────────────────────────┘│
│          │                                                       │
│          │ KPI STRIP                                              │
│          │ [Age:9d] [Remaining:6d] [Complete:50%] [Pending:2] [Rev:1]│
│          │                                                       │
│          │ TABS                                                   │
│          │ [Overview] [Dept Activities] [Revisions] [Attachments]│
│          │ [Timeline] [Comments] [Analytics]                      │
│          │                                                       │
│          │ ─── TAB CONTENT ─────────────────────────────────────│
│          │ (see tab wireframes below)                             │
└─────────┴────────────────────────────────────────────────────────┘
```

### 3.4 RFQ Detail — Tab 2: Department Activities

```
┌────────────────────────────────────────────────────────────────┐
│ DEPARTMENT ACTIVITY CARDS (2-column grid)                       │
│                                                                  │
│ ┌─────────────────────────────┐ ┌─────────────────────────────┐│
│ │ MANUFACTURING ENGINEERING   │ │ TOOL ENGINEERING             ││
│ │ ● In Progress               │ │ ✓ Completed                  ││
│ │ Assigned: Suresh Reddy      │ │ Assigned: Vikram Singh       ││
│ │ Target: 20 Jun              │ │ Completed: 18 Jun            ││
│ │ Age: 5d  Overdue: —         │ │ Age: 4d  Delay: 0d          ││
│ │ [Open Task] [Comment]       │ │ [View] [Comment]             ││
│ └─────────────────────────────┘ └─────────────────────────────┘│
│                                                                  │
│ ┌─────────────────────────────┐ ┌─────────────────────────────┐│
│ │ MATERIAL                    │ │ SOURCING                     ││
│ │ ✓ Completed                 │ │ ○ Assigned                   ││
│ │ Assigned: Deepa Nair        │ │ Assigned: Kiran Deshmukh    ││
│ │ Completed: 19 Jun           │ │ Target: 20 Jun              ││
│ │ Age: 3d  Delay: 0d          │ │ Age: 5d  Overdue: —         ││
│ │ [View] [Comment]            │ │ [Open Task] [Comment]        ││
│ └─────────────────────────────┘ └─────────────────────────────┘│
│                                                                  │
│ ┌─────────────────────────────┐ ┌─────────────────────────────┐│
│ │ DEVELOPMENT                 │ │ CUSTOMER PRICING             ││
│ │ ◐ Waiting (consolidation)   │ │ ○ Not Started               ││
│ │ Owner: Amit Patel           │ │ Owner: Neha Joshi           ││
│ │                              │ │                              ││
│ └─────────────────────────────┘ └─────────────────────────────┘│
│                                                                  │
│ ┌─────────────────────────────────────────────────────────────┐│
│ │ MANAGEMENT                                                    ││
│ │ ○ Not Started • Pending parallel review completion            ││
│ └─────────────────────────────────────────────────────────────┘│
└────────────────────────────────────────────────────────────────┘
```

### 3.5 Task Page (Desktop)

```
┌──────────────────────────────────────────────────────────────────┐
│ SIDEBAR │ My Tasks                                               │
├─────────┼────────────────────────────────────────────────────────┤
│          │ STATUS TABS                                            │
│          │ [All(12)] [Assigned(3)] [In Progress(5)] [Overdue(2)] │
│          │ [Completed(2)]                                         │
│          │                                                       │
│          │ TABLE                                                  │
│          │ ┌────────────────────────────────────────────────────┐│
│          │ │RFQ#      │Customer │Status      │Assigned│Due  │Age││
│          │ ├──────────┼─────────┼────────────┼────────┼─────┼───┤│
│          │ │0001      │Tata     │●In Progress│15 Jun  │20Jun│5d ││
│          │ │0003      │M&M      │○Assigned   │18 Jun  │25Jun│1d ││
│          │ │0002      │Maruti   │⚠Overdue    │12 Jun  │18Jun│7d ││
│          │ └────────────────────────────────────────────────────┘│
└─────────┴────────────────────────────────────────────────────────┘
```

### 3.6 Mobile Layout — RFQ List

```
┌────────────────────────────┐
│ RFQs            🔔(3) 👤   │
├────────────────────────────┤
│ [Search____________] [⊞]  │
│                            │
│ KPI (scrollable row)       │
│ [38 Open][5 Today][8 Over] │
│                            │
│ ┌────────────────────────┐ │
│ │ RFQ-2026-06-0001       │ │
│ │ Tata • BRK-4521        │ │
│ │ [Par.Review] [HIGH]    │ │
│ │ Age: 9d  Due: 25 Jun   │ │
│ └────────────────────────┘ │
│                            │
│ ┌────────────────────────┐ │
│ │ RFQ-2026-06-0002       │ │
│ │ Maruti • HNG-7832      │ │
│ │ [Pricing] [CRITICAL]   │ │
│ │ Age: 7d  Due: 28 Jun   │ │
│ └────────────────────────┘ │
│                            │
│ ┌────────────────────────┐ │
│ │ RFQ-2026-06-0003       │ │
│ │ M&M • XMB-1123         │ │
│ │ [Development] [NORMAL] │ │
│ │ Age: 4d  Due: 5 Jul    │ │
│ └────────────────────────┘ │
│                            │
├────────────────────────────┤
│ [Dash][RFQs][Tasks][Notif] │
└────────────────────────────┘
```

### 3.7 Mobile Layout — RFQ Detail

```
┌────────────────────────────┐
│ ← RFQ-2026-06-0001        │
├────────────────────────────┤
│ Tata Motors                │
│ Front Bumper Bracket LH    │
│ [Parallel Review] [HIGH]   │
│                            │
│ ┌──────┐┌──────┐┌──────┐  │
│ │Age   ││Rem   ││Done  │  │
│ │9d    ││6d    ││50%   │  │
│ └──────┘└──────┘└──────┘  │
│                            │
│ TABS (scrollable)          │
│ [Overview][Depts][Rev]...  │
│                            │
│ ── Tab Content ──          │
│ (card layout, stacked)     │
├────────────────────────────┤
│ [Dash][RFQs][Tasks][Notif] │
└────────────────────────────┘
```

### 3.8 Tablet Layout — RFQ List

```
┌─────────────────────────────────────────────┐
│ RFQs                      🔔(3) 👤 [+Create] │
├─────────────────────────────────────────────┤
│ KPI: [38 Open][5 Today][8 Over][₹4Cr Pipe]  │
│                                              │
│ [Search______][Status▼][Priority▼][Filter▼]  │
│                                              │
│ COMPACT TABLE (fewer columns)                │
│ ┌──────────────────────────────────────────┐ │
│ │RFQ#     │Customer│Stage     │Due  │Pr│Age│ │
│ ├─────────┼────────┼──────────┼─────┼──┼───┤ │
│ │0001     │Tata    │Par.Rev   │25Jun│H │9d │ │
│ │0002     │Maruti  │Pricing   │28Jun│C │7d │ │
│ └──────────────────────────────────────────┘ │
└─────────────────────────────────────────────┘
```


---

## 4. Component Library

### 4.1 KPI Card
```
┌──────────────────┐
│ label (xs muted) │
│ value (xl bold)  │
│ ▲ +12% (xs)     │
└──────────────────┘
```
**Props:** `label`, `value`, `trend?`, `color?`, `href?`
**Sizes:** Compact (grid-cols-5) on desktop, scrollable row on mobile

### 4.2 Status Badge
```
[● Status Label]
```
**Variants (by stage):**
| Stage | Background | Text |
|-------|-----------|------|
| RFQ Received | bg-blue-500/15 | text-blue-400 |
| RFQ Preparation | bg-indigo-500/15 | text-indigo-400 |
| Department Reviews | bg-purple-500/15 | text-purple-400 |
| Consolidation | bg-violet-500/15 | text-violet-400 |
| Pricing Review | bg-amber-500/15 | text-amber-400 |
| Management Review | bg-orange-500/15 | text-orange-400 |
| Quote Ready | bg-cyan-500/15 | text-cyan-400 |
| Quote Submitted | bg-teal-500/15 | text-teal-400 |
| Won | bg-green-500/15 | text-green-400 |
| Lost | bg-red-500/15 | text-red-400 |
| Overdue | bg-red-500/15 text-red-400 (pulsing) |

### 4.3 Priority Indicator
| Priority | Style |
|----------|-------|
| Low | text-gray-400 |
| Normal | text-blue-400 |
| High | text-orange-400 |
| Critical | text-red-400 (pulsing dot) |

### 4.4 Department Activity Card
```
┌───────────────────────────────────────┐
│ [Icon] DEPARTMENT NAME    [Status ●]  │
├───────────────────────────────────────┤
│ Assigned: User Name                    │
│ Target: DD MMM    Age: Xd             │
│ Overdue: Yd (red) | Delay: 0d (green) │
├───────────────────────────────────────┤
│ Remarks: "text..."                     │
├───────────────────────────────────────┤
│ [Open Task]  [Comment]  [Timeline]    │
└───────────────────────────────────────┘
```

### 4.5 Timeline Entry
```
● Title                        DD MMM HH:MM
│ Description / details
│ By: User Name
```
**Colors:** Green (positive), Red (negative/reject), Blue (info), Orange (warning)

### 4.6 Filter Bar
```
[🔍 Search] [Dropdown▼] [Dropdown▼] [Dropdown▼] [More Filters▼] [Clear]
```
- Horizontal scroll on mobile
- "More Filters" reveals secondary row

### 4.7 Data Table
- Sticky header
- Sortable columns (click header)
- Row hover: bg-white/5
- Row click: navigate to detail
- Inline status dropdown on status column
- Responsive: collapses to cards below `md` breakpoint

### 4.8 Form Section
```
┌───────────────────────────────────────┐
│ ▼ Section Title                       │
├───────────────────────────────────────┤
│ [label] [input_____________]          │
│ [label] [input_____________]          │
│ [label] [select▼___________]          │
└───────────────────────────────────────┘
```
- Collapsible `<details>` sections
- 2-column grid on desktop, single column on mobile
- Validation errors shown inline below field

### 4.9 Empty State
```
┌───────────────────────────────────────┐
│         [illustration/icon]            │
│                                        │
│    No RFQs found                       │
│    Create your first RFQ to get        │
│    started tracking quotations.        │
│                                        │
│         [+ Create RFQ]                 │
└───────────────────────────────────────┘
```

### 4.10 Loading State
```
┌───────────────────────────────────────┐
│ ┌────┐ ┌────┐ ┌────┐ ┌────┐ ┌────┐  │  ← KPI skeleton
│ │░░░░│ │░░░░│ │░░░░│ │░░░░│ │░░░░│  │
│ └────┘ └────┘ └────┘ └────┘ └────┘  │
│                                        │
│ ░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░  │  ← Table skeleton
│ ░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░  │
│ ░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░  │
└───────────────────────────────────────┘
```
- Shimmer animation on placeholder blocks
- Same layout shape as final content

### 4.11 Error State
```
┌───────────────────────────────────────┐
│ ⚠ Something went wrong                │
│                                        │
│ We couldn't load your RFQs.           │
│ Please try again or contact support.   │
│                                        │
│ [Retry]  [Go to Dashboard]            │
└───────────────────────────────────────┘
```

### 4.12 Notification Panel
```
┌───────────────────────────────┐
│ Notifications        [Mark All Read] │
│ [All][RFQ][Approval][Escalation]    │
├───────────────────────────────┤
│ ● New RFQ Assigned           2m │
│   RFQ-2026-06-0001 • Mfg Review  │
│                                   │
│ ● Clarification Requested    1h │
│   RFQ-2026-06-0002 • Material    │
│                                   │
│ ○ Task Completed            3h │
│   RFQ-2026-06-0001 • Tool Eng    │
└───────────────────────────────┘
```

---

## 5. State Screens

### 5.1 RFQ States
| State | Visual Indicator | Actions Available |
|-------|-----------------|-------------------|
| Active | Normal display | Full actions |
| Overdue | Red border glow on card, red age text | Escalation badge visible |
| On Hold | Yellow border, "HOLD" overlay badge | Resume action only |
| Archived | Dimmed opacity 60%, "[Archived]" tag | View only |
| Won | Green left border, ✓ icon | View only |
| Lost | Red left border, ✗ icon | View only |

### 5.2 Task States
| State | Card Appearance |
|-------|----------------|
| Assigned | Default, blue dot |
| In Progress | Blue border-left, pulsing indicator |
| Completed | Green border-left, ✓ badge |
| Overdue | Red border, overdue_days badge |
| Clarification Requested | Orange border, "?" icon |
| Rejected | Red border, "✗" icon |
| Revision Pending | Purple border, "↻" icon, "frozen" appearance |

---

## 6. Responsive Breakpoints

| Breakpoint | Width | Layout |
|-----------|-------|--------|
| Mobile | < 640px | Single column, card layout, bottom nav |
| Tablet | 640-1024px | Compact table, collapsible sidebar |
| Desktop | > 1024px | Full table, persistent sidebar |

### Responsive Rules
| Component | Desktop | Tablet | Mobile |
|-----------|---------|--------|--------|
| Sidebar | Fixed 240px | Collapsible icon-only | Hidden (bottom nav) |
| KPI Strip | 5-9 cards row | 4-5 cards row | Horizontal scroll |
| Data Table | Full columns | Reduced columns | Card list |
| Filter Bar | Single row | Single row | Stacked / sheet |
| Form | 2-3 col grid | 2 col grid | Single column |
| Detail Tabs | Horizontal | Horizontal | Scrollable |
| Dept Cards | 2-col grid | 2-col grid | Single column stack |

---

## 7. Accessibility

| Requirement | Implementation |
|-------------|---------------|
| Keyboard nav | All interactive elements focusable, tab order logical |
| Screen reader | ARIA labels on badges, status, icons |
| High contrast | All text meets WCAG AA (4.5:1 ratio) |
| Focus visible | Ring-2 ring-primary on focus |
| Skip nav | Hidden "Skip to content" link |
| Table headers | `<th scope="col">` on all columns |
| Form labels | Every input has associated `<label>` |
| Error announce | `aria-live="polite"` on error regions |
| Color-blind safe | Status uses icon + text, not color alone |

---

## 8. Create RFQ Form (6 sections)

```
┌─────────────────────────────────────────────────────────────┐
│ ← Back │ Create New RFQ                         [Save Draft]│
├─────────────────────────────────────────────────────────────┤
│                                                              │
│ ▼ 1. Customer Information                                   │
│ ┌────────────────────┐ ┌────────────────────┐              │
│ │Customer Name*    ▼ │ │Customer RFQ Number*│              │
│ └────────────────────┘ └────────────────────┘              │
│ ┌────────────────────┐ ┌────────────────────┐              │
│ │Part Number*        │ │Drawing Number*     │              │
│ └────────────────────┘ └────────────────────┘              │
│ ┌────────────────────┐ ┌────────────────────┐              │
│ │Customer Revision   │ │Contact Person      │              │
│ └────────────────────┘ └────────────────────┘              │
│                                                              │
│ ▼ 2. Product Information                                    │
│ ┌──────────┐ ┌──────────┐ ┌──────────────────┐            │
│ │Industry ▼│ │Prod Type▼│ │Mfg Process*    ▼ │            │
│ └──────────┘ └──────────┘ └──────────────────┘            │
│ ┌────────────────────┐ ┌────────────────────┐              │
│ │Part Name*          │ │Part Description    │              │
│ └────────────────────┘ └────────────────────┘              │
│ ┌──────────┐ ┌──────────┐                                  │
│ │Ann.Volume│ │SOP Date  │                                  │
│ └──────────┘ └──────────┘                                  │
│                                                              │
│ ▼ 3. Commercial Information                                 │
│ ┌──────────┐ ┌──────────────────┐ ┌──────────┐            │
│ │Target ₹  │ │Business Potential│ │Priority ▼│            │
│ └──────────┘ └──────────────────┘ └──────────┘            │
│                                                              │
│ ▼ 4. Assignment & Target Dates                              │
│ ┌──────────────────────┐                                    │
│ │Development Engineer*▼│                                    │
│ └──────────────────────┘                                    │
│ Target Dates:                                                │
│ ┌──────────────┐ ┌──────────────┐                          │
│ │Manufacturing │ │Tool Eng      │                          │
│ └──────────────┘ └──────────────┘                          │
│ ┌──────────────┐ ┌──────────────┐                          │
│ │Material      │ │Sourcing      │                          │
│ └──────────────┘ └──────────────┘                          │
│                                                              │
│ ▼ 5. Attachments                                            │
│ [Drop files here or click to upload]                         │
│ Categories: Customer RFQ | 2D | 3D | STEP | Other          │
│                                                              │
│ ▼ 6. Summary (read-only)                                    │
│ Auto RFQ Number: RFQ-2026-06-0006                           │
│ Status: RFQ Received                                         │
│ Created: 19 Jun 2026                                         │
│                                                              │
│ [Cancel]                    [Save as Draft] [Create RFQ →]   │
└─────────────────────────────────────────────────────────────┘
```

---

## 9. Global Search

```
┌─────────────────────────────────────┐
│ 🔍 Search RFQs, customers, parts...│
├─────────────────────────────────────┤
│ RFQs                                 │
│  RFQ-2026-06-0001 • Tata • Bracket  │
│  RFQ-2026-06-0004 • Bajaj • Cover   │
│                                      │
│ Customers                            │
│  Tata Motors                         │
│                                      │
│ Parts                                │
│  BRK-4521 • Front Bumper Bracket    │
└─────────────────────────────────────┘
```
- Triggered by `Ctrl+K` / click search
- Searches: rfq_number, customer_name, part_number, drawing_number
- Results grouped by entity type
- Click navigates to detail page

---

## 10. File Manifest

| File | Purpose |
|---|---|
| `docs/UI_UX_SPECIFICATION.md` | This document |
| `src/components/RfqKpiStrip.astro` | Reusable KPI card strip |
| `src/components/DeptActivityCard.astro` | Department activity card |
