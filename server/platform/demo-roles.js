// Each row follows a specialty across five different employers.
export const teams = [
  [
    "Lattice Grove",
    "lattice",
    "Bengaluru",
    "builds tools for independent retailers to manage orders and inventory",
  ],
  [
    "Relay Orchard",
    "relay",
    "Pune",
    "connects regional carriers with warehouses and dispatch teams",
  ],
  [
    "Finch Ledger",
    "finch",
    "Mumbai",
    "helps small businesses reconcile payments and manage cash flow",
  ],
  [
    "Cedar Classroom",
    "cedar",
    "Hyderabad",
    "helps teachers plan lessons and track progress across schools",
  ],
  [
    "Northbank Health",
    "northbank",
    "Chennai",
    "makes appointment and referral software for outpatient clinics",
  ],
  [
    "Fieldnote Cloud",
    "fieldnote",
    "Remote · India",
    "builds infrastructure for developers to monitor distributed applications",
  ],
  [
    "Emberline Energy",
    "emberline",
    "Gurugram",
    "helps operators monitor solar farms and battery storage",
  ],
];

// Title, primary skill, work to own, and a concrete incident to discuss.
export const tracks = [
  [
    "Frontend engineering",
    "TypeScript, Accessibility",
    "a keyboard-first search flow",
    "measured time to the first useful result",
    [
      [
        "Frontend Engineer",
        "React",
        "rebuild the point-of-sale checkout for low-end tablets",
        "the basket resets when the connection drops",
      ],
      [
        "Mobile Web Engineer",
        "Vue",
        "deliver an offline dispatch board for drivers",
        "a route change is lost after reconnecting",
      ],
      [
        "UI Platform Engineer",
        "Web Components",
        "maintain the component library for reporting tools",
        "keyboard users get stuck in a date picker",
      ],
      [
        "Learning Experience Engineer",
        "Next.js",
        "make interactive lesson pages load on slow networks",
        "a lesson takes eight seconds to become usable",
      ],
      [
        "Senior Frontend Engineer",
        "React",
        "improve the appointment calendar for reception staff",
        "a booking shows up twice in the calendar",
      ],
    ],
  ],
  [
    "Backend engineering",
    "PostgreSQL, API design",
    "a retry-safe event processor",
    "tracked duplicate writes per million requests",
    [
      [
        "Backend Engineer",
        "Go",
        "build carrier webhooks and shipment tracking APIs",
        "a carrier sends updates out of order",
      ],
      [
        "Payments Engineer",
        "Java",
        "own settlement processing and ledger reconciliation",
        "a retry creates two refunds",
      ],
      [
        "API Engineer",
        "Node.js",
        "build classroom roster imports and validation",
        "two bulk imports overwrite each other",
      ],
      [
        "Integration Engineer",
        "Python",
        "connect scheduling services with clinic software",
        "an appointment update never reaches the clinic",
      ],
      [
        "Distributed Systems Engineer",
        "Rust",
        "scale ingestion for high-volume trace data",
        "one tenant saturates the ingestion queue",
      ],
    ],
  ],
  [
    "Data and analytics",
    "SQL, Data modelling",
    "a warehouse quality dashboard",
    "compared reporting totals with source records",
    [
      [
        "Risk Analyst",
        "Python",
        "investigate unusual payment patterns and false alerts",
        "fraud alerts double after a policy change",
      ],
      [
        "Learning Data Analyst",
        "Tableau",
        "measure lesson completion across cohorts",
        "a tracking change inflates completion rates",
      ],
      [
        "Analytics Engineer",
        "dbt",
        "model appointment capacity and waiting times",
        "two reports disagree on weekly visits",
      ],
      [
        "Data Engineer",
        "Spark",
        "build streaming pipelines for platform telemetry",
        "late events skew a daily report",
      ],
      [
        "Forecasting Scientist",
        "Time series",
        "forecast hourly generation from weather and meter readings",
        "forecast accuracy falls during monsoon season",
      ],
    ],
  ],
  [
    "Product design",
    "Figma, User research",
    "a guided setup prototype",
    "observed users completing tasks without prompts",
    [
      [
        "Product Designer",
        "Prototyping",
        "design lesson planning workflows for teachers",
        "new teachers abandon their first lesson",
      ],
      [
        "Service Designer",
        "Journey mapping",
        "simplify patient intake across clinics",
        "patients repeatedly enter the same details",
      ],
      [
        "Developer Experience Designer",
        "Interaction design",
        "make incident timelines easy to navigate",
        "engineers struggle to locate the first error",
      ],
      [
        "Data Visualisation Designer",
        "Information design",
        "design control room views for energy operators",
        "a critical alert is buried under routine updates",
      ],
      [
        "Design Systems Lead",
        "Design tokens",
        "unify inventory and checkout interfaces",
        "two apps use conflicting interaction patterns",
      ],
    ],
  ],
  [
    "Product management",
    "Roadmapping, Product analytics",
    "a staged onboarding rollout",
    "compared activation across rollout cohorts",
    [
      [
        "Product Manager, Scheduling",
        "Discovery",
        "reduce appointment no-shows with better reminders",
        "reminders increase cancellations",
      ],
      [
        "Technical Product Manager",
        "Developer tools",
        "prioritise new debugging tools for engineering teams",
        "developers try a tool once and leave",
      ],
      [
        "Product Lead, Storage",
        "Strategy",
        "plan battery optimisation features for grid operators",
        "two operators need incompatible defaults",
      ],
      [
        "Growth Product Manager",
        "Experimentation",
        "help shops complete their first catalogue upload",
        "a shorter signup flow lowers activation",
      ],
      [
        "Associate Product Manager",
        "Customer interviews",
        "improve delivery exception management",
        "dispatchers ignore a new escalation tool",
      ],
    ],
  ],
  [
    "Cloud infrastructure",
    "Linux, Observability",
    "a staged deployment pipeline",
    "tracked recovery time during a rollback drill",
    [
      [
        "Site Reliability Engineer",
        "Kubernetes",
        "improve availability of the trace query service",
        "query latency triples during deployments",
      ],
      [
        "IoT Platform Engineer",
        "MQTT",
        "manage gateway updates across remote solar sites",
        "a firmware rollout disconnects older gateways",
      ],
      [
        "Cloud Engineer",
        "Terraform",
        "standardise environments for store applications",
        "a configuration change causes regional drift",
      ],
      [
        "Platform Engineer",
        "Docker",
        "provide build and release tools for logistics services",
        "a build succeeds locally but fails in CI",
      ],
      [
        "Database Reliability Engineer",
        "PostgreSQL",
        "keep settlement databases healthy under peak loads",
        "replica lag grows during month-end close",
      ],
    ],
  ],
  [
    "Customer operations",
    "Process improvement, Reporting",
    "a support escalation playbook",
    "audited resolution times and repeat requests",
    [
      [
        "Operations Analyst",
        "Excel",
        "coordinate maintenance schedules across generation sites",
        "two crews are assigned to the same site",
      ],
      [
        "Merchant Success Manager",
        "Account management",
        "help retailers onboard staff and migrate catalogues",
        "a customer plans to leave after a difficult migration",
      ],
      [
        "Dispatch Operations Lead",
        "Capacity planning",
        "run daily handoffs between hubs and local carriers",
        "a hub misses its evening dispatch window",
      ],
      [
        "Implementation Specialist",
        "Reconciliation",
        "guide new clients through their first monthly close",
        "an imported statement contains missing entries",
      ],
      [
        "Customer Education Specialist",
        "Instructional design",
        "develop workshops for school administrators",
        "teachers stop attending after the first workshop",
      ],
    ],
  ],
];
