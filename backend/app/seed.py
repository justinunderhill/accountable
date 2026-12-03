"""Deterministic sample data: the CRM of a B2B software and services company.

Every date is relative to the day the seed runs, so the dashboard always looks
current. The same `now` always gives exactly the same rows.

Run `uv run python -m backend.app.seed` (or `npm run seed`) to reset the database.
"""

import random
from dataclasses import dataclass
from datetime import date, datetime, time, timedelta
from itertools import pairwise
from pathlib import Path

import sqlalchemy as sa

from . import db, rules

RANDOM_SEED = 20261121

# name, industry, website, notes
ORGANIZATIONS = [
    (
        "Northbeam Software",
        "Technology",
        "https://northbeam.example.com",
        "Mid-size SaaS vendor. Buys through a central IT budget each spring.",
    ),
    (
        "Quillstack Systems",
        "Technology",
        "https://quillstack.example.com",
        "Fast-growing dev tools company, keen on integrations.",
    ),
    ("Lattice Cloud", "Technology", "https://latticecloud.example.com", "Hosting provider. Long procurement cycles."),
    (
        "Brightpath Analytics",
        "Technology",
        "https://brightpath.example.com",
        "Analytics consultancy that resells our services.",
    ),
    (
        "Tidewater Data",
        "Technology",
        "https://tidewaterdata.example.com",
        "Data brokerage. Security reviews are strict.",
    ),
    (
        "Cobalt Bank",
        "Finance",
        "https://cobaltbank.example.com",
        "Regional bank with 40 branches. Long-standing customer.",
    ),
    ("Alder Capital", "Finance", "https://aldercapital.example.com", "Investment firm. Decisions go through the CFO."),
    (
        "Summit Mutual",
        "Finance",
        "https://summitmutual.example.com",
        "Insurance mutual, modernizing its claims systems.",
    ),
    (
        "Harbor Credit Union",
        "Finance",
        "https://harborcu.example.com",
        "Member-owned credit union, careful with spend.",
    ),
    ("Northwind Health", "Healthcare", "https://northwindhealth.example.com", "Hospital group with six sites."),
    ("Clearwater Clinics", "Healthcare", "https://clearwaterclinics.example.com", "Network of outpatient clinics."),
    (
        "Meridian Labs",
        "Healthcare",
        "https://meridianlabs.example.com",
        "Diagnostic lab chain. Interested in automation.",
    ),
    ("Sunrise Pediatrics", "Healthcare", "https://sunrisepeds.example.com", "Small practice group, quick to decide."),
    ("Brightline Retail", "Retail", "https://brightline.example.com", "Department stores in the Midwest."),
    ("Fernway Outfitters", "Retail", "https://fernway.example.com", "Outdoor gear retailer, strong online sales."),
    ("Pennant Home Goods", "Retail", "https://pennanthome.example.com", "Met at a trade show. No project yet."),
    (
        "Kestrel Manufacturing",
        "Manufacturing",
        "https://kestrelmfg.example.com",
        "Precision parts maker with three plants.",
    ),
    ("Ferro Industries", "Manufacturing", "https://ferro.example.com", "Steel fabrication. Big buyer of services."),
    ("Oakmont Plastics", "Manufacturing", "https://oakmontplastics.example.com", "Packaging manufacturer."),
    (
        "Halverson Logistics",
        "Logistics",
        "https://halverson.example.com",
        "Trucking and warehousing across the Southeast.",
    ),
    ("Bluewater Freight", "Logistics", "https://bluewaterfreight.example.com", "Ocean freight forwarder."),
    ("Crossdock Partners", "Logistics", "https://crossdock.example.com", "Third-party logistics provider."),
    ("Maple Ridge College", "Education", "https://mapleridge.example.edu", "Community college, budget set each July."),
    (
        "Westbrook Academy Trust",
        "Education",
        "https://westbrook.example.org",
        "Group of four schools. Early conversations only.",
    ),
    (
        "Lakeshore University",
        "Education",
        "https://lakeshore.example.edu",
        "Research university with a central IT office.",
    ),
]
ORGS_WITHOUT_DEALS = {"Pennant Home Goods", "Westbrook Academy Trust"}

FIRST_NAMES = [
    "Lena",
    "Daniel",
    "Priya",
    "Grace",
    "Tom",
    "Sam",
    "Ana",
    "Chris",
    "Rachel",
    "Marcus",
    "Maria",
    "James",
    "Aisha",
    "Kevin",
    "Sofia",
    "Ethan",
    "Nina",
    "Omar",
    "Hannah",
    "Lucas",
    "Mei",
    "David",
    "Olivia",
    "Raj",
    "Emma",
    "Carlos",
    "Julia",
    "Ben",
    "Fatima",
    "Noah",
    "Chloe",
    "Victor",
    "Ingrid",
    "Tariq",
    "Elena",
    "Ryan",
    "Yuki",
    "Paul",
    "Zoe",
    "Andre",
]
LAST_NAMES = [
    "Fischer",
    "Reyes",
    "Natarajan",
    "Whitfield",
    "Okafor",
    "Whitaker",
    "Costa",
    "Lam",
    "Ng",
    "Bell",
    "Lopez",
    "Carter",
    "Rahman",
    "Murphy",
    "Rossi",
    "Hughes",
    "Petrov",
    "Haddad",
    "Schmidt",
    "Moreau",
    "Chen",
    "Kim",
    "Brooks",
    "Patel",
    "Novak",
    "Silva",
    "Berg",
    "Turner",
    "Ali",
    "Foster",
    "Dubois",
    "Ivanova",
    "Larsen",
    "Mensah",
    "Garcia",
    "Walsh",
    "Tanaka",
    "Jensen",
    "Price",
    "Romero",
]
JOB_TITLES = [
    "Chief Financial Officer",
    "VP of Operations",
    "IT Director",
    "Head of Procurement",
    "Operations Manager",
    "Chief Technology Officer",
    "Finance Manager",
    "Project Manager",
    "Head of Data",
    "Director of Sales Operations",
    "Systems Administrator",
    "Chief Executive Officer",
    "Purchasing Lead",
    "Head of Customer Service",
    "Engineering Manager",
]
CONTACTS_PER_ORG = [5, 4, 3, 3, 2, 5, 4, 4, 2, 5, 3, 3, 2, 5, 4, 1, 4, 4, 2, 4, 3, 2, 3, 1, 2]

DEAL_NAMES = [
    "Data platform migration",
    "Annual support renewal",
    "Payroll integration",
    "Inventory forecasting pilot",
    "Patient portal refresh",
    "Support desk add-on",
    "Shop floor dashboards",
    "Route planning trial",
    "Student records cleanup",
    "Store analytics starter",
    "Claims workflow review",
    "Treasury reporting suite",
    "Clinic scheduling platform",
    "Fleet telematics pilot",
    "Loyalty program rebuild",
    "Data warehouse audit",
    "Campus Wi-Fi analytics",
    "Returns portal",
    "Underwriting data feed",
    "Warehouse analytics",
    "Security assessment",
    "ERP connector bundle",
    "Telehealth integration",
    "POS integration rollout",
    "Quality tracking module",
    "Policy admin migration",
    "Managed services contract",
    "Annual licence uplift",
    "Advisor CRM rollout",
    "Lab results interface",
    "Cloud backup service",
    "Plant monitoring",
    "Customer data platform",
    "Compliance reporting",
    "Dispatch optimisation",
    "Mobile app rebuild",
    "Billing system replacement",
    "Kiosk software",
    "Research data lake",
    "Document management upgrade",
    "Single sign-on rollout",
    "Network monitoring",
    "Vendor portal",
    "Forecasting workshop",
    "Disaster recovery plan",
    "Email archiving",
    "Field service app",
    "Supplier scorecards",
    "Contract renewal",
    "Help desk outsourcing",
    "API gateway setup",
    "Training program",
    "Dashboard refresh",
    "Data quality review",
    "Reporting automation",
    "Customer onboarding portal",
    "Shipment tracking feed",
    "Budgeting tool rollout",
    "Cyber insurance audit",
    "Learning platform pilot",
    "Energy usage analytics",
    "Order management upgrade",
    "Device management",
    "Fraud detection pilot",
    "Pricing engine",
    "Analytics training",
    "Archive migration",
    "Website redesign",
    "Mobile scanning app",
    "Integration health check",
]

CALLS = [
    "Intro call with {first} to understand their current setup",
    "Call with {first} about timing and budget",
    "Walked {first} through the pricing options",
    "Quick check-in call with {first}",
    "Discussed the rollout plan with {first}",
    "Call with {first} and their IT lead about security questions",
    "{first} asked for a reference customer in {industry}",
    "Talked through contract terms with {first}",
]
EMAILS = [
    "Sent {first} the proposal for {deal}",
    "Emailed {first} a summary of our last meeting",
    "Sent case study from another {industry} customer",
    "Followed up with {first} on open questions",
    "Shared the implementation timeline with {first}",
    "Sent {first} the updated quote",
    "Emailed the security questionnaire answers",
    "Sent meeting notes and next steps to {first}",
]
NOTES = [
    "{first} is the main decision maker for {deal}",
    "Budget approved for next quarter, according to {first}",
    "They are also talking to two other vendors",
    "{first} prefers email over calls",
    "Procurement needs three quotes before signing",
    "Good meeting. {first} wants a demo for the wider team",
    "Legal review expected to take two weeks",
    "{first} is moving to a new role in the spring",
]
FOLLOW_UP_TASKS = [
    "Send revised pricing to {first}",
    "Book a demo with {first}'s team",
    "Check in with {first} on the contract",
    "Chase signed order form for {deal}",
    "Share onboarding plan with {first}",
    "Call {first} about the security review",
    "Send {first} the reference contact",
    "Confirm kickoff date for {deal}",
]
DESCRIPTIONS = {"call": CALLS, "email": EMAILS, "note": NOTES}

ACTIVITY_COUNT = 250
# Days from today: 15 coming up, 6 overdue and 4 beyond the next 7 days.
OPEN_FOLLOW_UP_DAYS = [0, 0, 1, 1, 2, 2, 3, 3, 4, 5, 5, 6, 6, 7, 7, -1, -2, -3, -5, -8, -12, 10, 14, 18, 25]
DONE_FOLLOW_UP_DAYS = [-1, -2, -3, -4, -6, -7, -9, -10, -14, -20]


class _Clock:
    """Turns day offsets and times into stored strings, never later than now."""

    def __init__(self, now: datetime):
        self.now = now.replace(microsecond=0)
        self.today = self.now.date()

    def day(self, offset: int) -> date:
        return self.today + timedelta(days=offset)

    def at(self, day: date, hour: int, minute: int = 0) -> str:
        moment = datetime.combine(day, time(hour, minute))
        if moment > self.now:
            moment = self.now - timedelta(minutes=5 + minute % 50)
        return moment.isoformat(timespec="seconds")


def _month_start(today: date, months_back: int) -> date:
    year, month = today.year, today.month - months_back
    while month < 1:
        month += 12
        year -= 1
    return date(year, month, 1)


def _month_end(start: date) -> date:
    next_month = date(start.year + (start.month == 12), start.month % 12 + 1, 1)
    return next_month - timedelta(days=1)


def _round_value(rng: random.Random, low: int, high: int) -> int:
    """A round-ish dollar value between low and high, in cents."""
    step = 500 if high <= 50_000 else 1_000
    dollars = rng.randrange(low // step, high // step + 1) * step
    return max(5_000, min(150_000, dollars)) * 100


@dataclass
class _DealPlan:
    stage: str
    close: date
    value_cents: int
    # None for the stage's usual probability.
    probability_by_hand: int | None = None


def _build_organizations(rng: random.Random, clock: _Clock) -> list[dict]:
    organizations = []
    for org_id, (name, industry, website, notes) in enumerate(ORGANIZATIONS, start=1):
        created = clock.at(clock.day(-rng.randrange(200, 400)), 9 + org_id % 8)
        organizations.append(
            {
                "id": org_id,
                "name": name,
                "website": website,
                "industry": industry,
                "notes": notes,
                "created_at": created,
                "updated_at": created,
            }
        )
    return organizations


def _shuffled_statuses(rng: random.Random, count: int) -> list[str]:
    """Roughly 40% leads, 25% qualified and 35% customers."""
    statuses = ["lead"] * round(count * 0.40) + ["qualified"] * round(count * 0.25)
    statuses += ["customer"] * (count - len(statuses))
    rng.shuffle(statuses)
    return statuses


def _build_contacts(rng: random.Random, clock: _Clock, organizations: list[dict]) -> list[dict]:
    statuses = _shuffled_statuses(rng, sum(CONTACTS_PER_ORG))
    people = [(first, last) for first in FIRST_NAMES for last in LAST_NAMES]
    rng.shuffle(people)
    employers = [org for org, count in zip(organizations, CONTACTS_PER_ORG, strict=True) for _ in range(count)]
    contacts = []
    for contact_id, org in enumerate(employers, start=1):
        first, last = people[contact_id - 1]
        domain = org["website"].split("//")[1]
        created = clock.at(clock.day(-rng.randrange(60, 380)), 10 + contact_id % 7)
        contacts.append(
            {
                "id": contact_id,
                "name": f"{first} {last}",
                "email": f"{first.lower()}.{last.lower()}@{domain}",
                "phone": f"(555) {rng.randrange(200, 999)}-{rng.randrange(1000, 9999)}",
                "job_title": rng.choice(JOB_TITLES),
                "organization_id": org["id"],
                "status": statuses[contact_id - 1],
                "created_at": created,
                "updated_at": created,
            }
        )
    return contacts


def _plan_open_deals(rng: random.Random, clock: _Clock) -> list[_DealPlan]:
    counts = {"new": 9, "qualified": 8, "proposal": 7, "negotiation": 6}
    late = {("new", 0), ("qualified", 1), ("proposal", 0), ("negotiation", 1), ("negotiation", 3)}
    by_hand = {("qualified", 2): 35, ("proposal", 3): 40, ("negotiation", 0): 85, ("new", 4): 15}
    plans = []
    for stage, count in counts.items():
        for n in range(count):
            days_until_close = -rng.randrange(2, 21) if (stage, n) in late else rng.randrange(3, 121)
            value = _round_value(rng, 5_000, 120_000)
            plans.append(_DealPlan(stage, clock.day(days_until_close), value, by_hand.get((stage, n))))
    return plans


def _plan_won_deals(rng: random.Random, today: date) -> list[_DealPlan]:
    """At least one a month for the last 12 months, more and bigger lately."""
    plans = []
    for month in [*range(12), 5, 7, 8, 9, 9, 10, 10, 11, 11, 3, 6, 11, 1]:
        start = _month_start(today, 11 - month)
        end = min(_month_end(start), today)
        close = start + timedelta(days=rng.randrange(0, (end - start).days + 1))
        low = 15_000 + month * 6_000
        plans.append(_DealPlan("won", close, _round_value(rng, low, low + 45_000)))
    return plans


def _plan_lost_deals(rng: random.Random, clock: _Clock) -> list[_DealPlan]:
    return [_DealPlan("lost", clock.day(-rng.randrange(5, 330)), _round_value(rng, 5_000, 150_000)) for _ in range(12)]


def _deal_dates(rng: random.Random, clock: _Clock, plan: _DealPlan) -> tuple[date, date]:
    """When the deal started and when it last changed stage.

    Open deals started recently; closed deals started a month or three before closing.
    """
    if rules.is_open(plan.stage):
        return clock.day(-rng.randrange(14, 120)), clock.day(-1)
    return plan.close - timedelta(days=rng.randrange(30, 90)), plan.close


def _stage_path(rng: random.Random, stage: str) -> list[str]:
    """Every stage the deal has been in, ending with the one it's in now."""
    if stage == "won":
        return list(rules.FUNNEL_STAGES)
    if stage == "lost":
        return [*rules.OPEN_STAGES[: rng.randrange(1, 5)], "lost"]
    return list(rules.OPEN_STAGES[: rules.OPEN_STAGES.index(stage) + 1])


def _build_deal_history(clock: _Clock, deal_id: int, path: list[str], started: date, last_step: date) -> list[dict]:
    """The deal's stage changes, spread evenly, with the last one on `last_step`."""
    steps = len(path) - 1
    span = max((last_step - started).days, steps)
    history = []
    for step, (from_stage, to_stage) in enumerate(pairwise(path)):
        day = started + timedelta(days=round(span * (step + 1) / steps))
        history.append(
            {
                "deal_id": deal_id,
                "from_stage": from_stage,
                "to_stage": to_stage,
                "changed_at": clock.at(min(day, last_step), 9 + (deal_id + step) % 8, (deal_id * 13) % 60),
            }
        )
    return history


def _deal_row(deal_id: int, plan: _DealPlan, contact: dict, created: str) -> dict:
    by_hand = plan.probability_by_hand
    return {
        "id": deal_id,
        "name": DEAL_NAMES[deal_id - 1],
        "organization_id": contact["organization_id"],
        "contact_id": contact["id"],
        "stage": plan.stage,
        "value_cents": plan.value_cents,
        "probability": rules.DEFAULT_PROBABILITY[plan.stage] if by_hand is None else by_hand,
        "close_date": plan.close.isoformat(),
        "position": 0,
        "created_at": created,
        "updated_at": created,
    }


def _set_card_order(deals: list[dict]) -> None:
    """Open columns by close date; Won and Lost with the latest first."""
    for stage in rules.STAGES:
        column = [d for d in deals if d["stage"] == stage]
        column.sort(key=lambda d: d["close_date"], reverse=stage in rules.CLOSED_STAGES)
        for position, deal in enumerate(column):
            deal["position"] = position


def _number_by_time(rows: list[dict], time_field: str) -> None:
    rows.sort(key=lambda row: row[time_field])
    for row_id, row in enumerate(rows, start=1):
        row["id"] = row_id


def _build_deals(rng: random.Random, clock: _Clock, contacts: list[dict]) -> tuple[list[dict], list[dict]]:
    """The deals and their stage changes."""
    plans = _plan_open_deals(rng, clock) + _plan_won_deals(rng, clock.today) + _plan_lost_deals(rng, clock)
    deals = []
    stage_changes = []
    for deal_id, plan in enumerate(plans, start=1):
        contact = contacts[(deal_id * 7) % len(contacts)]
        started, last_step = _deal_dates(rng, clock, plan)
        path = _stage_path(rng, plan.stage)
        stage_changes += _build_deal_history(clock, deal_id, path, started, last_step)
        deals.append(_deal_row(deal_id, plan, contact, clock.at(started, 9 + deal_id % 8)))
    _set_card_order(deals)
    _number_by_time(stage_changes, "changed_at")
    return deals, stage_changes


class _ActivityLog:
    """Writes activities about the sample contacts and deals."""

    def __init__(
        self,
        rng: random.Random,
        clock: _Clock,
        organizations: list[dict],
        contacts: list[dict],
        deals: list[dict],
    ):
        self.rng = rng
        self.clock = clock
        self.contacts = contacts
        self.deals = deals
        self.industries = {org["id"]: org["industry"].lower() for org in organizations}
        self.contact_by_id = {contact["id"]: contact for contact in contacts}
        self.deal_by_id = {deal["id"]: deal for deal in deals}
        self.activities: list[dict] = []

    def build(self) -> list[dict]:
        """A few on every deal, and some on contacts directly."""
        for deal in self.deals:
            self._log_on_deal(deal)
        while len(self.activities) < ACTIVITY_COUNT:
            contact = self.rng.choice(self.contacts)
            self._log(self.clock.day(-self.rng.randrange(0, 150)), contact, None)
        _number_by_time(self.activities, "occurred_at")
        self._plan_follow_ups()
        return self.activities

    def _log_on_deal(self, deal: dict) -> None:
        started = date.fromisoformat(deal["created_at"][:10])
        today = self.clock.today
        ended = today if rules.is_open(deal["stage"]) else min(date.fromisoformat(deal["close_date"]), today)
        span = max((ended - started).days, 1)
        for _ in range(self.rng.randrange(2, 5)):
            day = started + timedelta(days=self.rng.randrange(0, span + 1))
            self._log(day, self.contact_by_id[deal["contact_id"]], deal)

    def _log(self, day: date, contact: dict, deal: dict | None) -> None:
        kind = self.rng.choice(rules.ACTIVITY_TYPES)
        when = self.clock.at(day, self.rng.randrange(8, 18), self.rng.choice([0, 15, 30, 45]))
        self.activities.append(
            {
                "type": kind,
                "description": self._describe(DESCRIPTIONS[kind], contact, deal),
                "occurred_at": when,
                "follow_up_date": None,
                "done": False,
                "contact_id": None if deal else contact["id"],
                "deal_id": deal["id"] if deal else None,
                "created_at": when,
                "updated_at": when,
            }
        )

    def _describe(self, templates: list[str], contact: dict, deal: dict | None) -> str:
        return self.rng.choice(templates).format(
            first=contact["name"].split()[0],
            deal=deal["name"] if deal else "the project",
            industry=self.industries[contact["organization_id"]],
        )

    def _plan_follow_ups(self) -> None:
        """Put the follow-ups on some of the most recent activities."""
        recent = sorted(self.activities, key=lambda a: a["occurred_at"], reverse=True)[:60]
        self.rng.shuffle(recent)
        follow_ups = [(offset, False) for offset in OPEN_FOLLOW_UP_DAYS] + [
            (offset, True) for offset in DONE_FOLLOW_UP_DAYS
        ]
        for activity, (offset, done) in zip(recent, follow_ups, strict=False):
            self._set_follow_up(activity, offset, done)

    def _set_follow_up(self, activity: dict, offset: int, done: bool) -> None:
        deal = self.deal_by_id.get(activity["deal_id"])
        contact = self.contact_by_id[deal["contact_id"] if deal else activity["contact_id"]]
        activity["follow_up_date"] = self.clock.day(offset).isoformat()
        activity["done"] = done
        activity["description"] = self._describe(FOLLOW_UP_TASKS, contact, deal)
        if activity["follow_up_date"] < activity["occurred_at"][:10]:
            # A follow-up is set when the activity is logged, so it can't come before it.
            occurred = self.clock.at(self.clock.day(offset - 2), 11)
            activity["occurred_at"] = activity["created_at"] = activity["updated_at"] = occurred


def build(now: datetime) -> dict[str, list[dict]]:
    """Every sample row, keyed by table name. Pure: the same `now` gives the same rows."""
    rng = random.Random(RANDOM_SEED)
    clock = _Clock(now)
    organizations = _build_organizations(rng, clock)
    contacts = _build_contacts(rng, clock, organizations)
    without_deals = {org["id"] for org in organizations if org["name"] in ORGS_WITHOUT_DEALS}
    dealing_contacts = [c for c in contacts if c["organization_id"] not in without_deals]
    deals, stage_changes = _build_deals(rng, clock, dealing_contacts)
    activities = _ActivityLog(rng, clock, organizations, contacts, deals).build()
    return {
        "organizations": organizations,
        "contacts": contacts,
        "deals": deals,
        "stage_changes": stage_changes,
        "activities": activities,
    }


def seed(conn: sa.Connection, now: datetime) -> None:
    """Load the sample data into empty tables."""
    rows = build(now)
    for table in (db.organizations, db.contacts, db.deals, db.stage_changes, db.activities):
        conn.execute(table.insert(), rows[table.name])


def reset_database(path: Path, now: datetime) -> None:
    """Empty the database and load the sample data, in one transaction.

    The tables are dropped and recreated in place rather than deleting the file,
    so this also works while the app has the file open.
    """
    engine = db.make_engine(path)
    try:
        with engine.begin() as conn:
            db.metadata.drop_all(conn)
            db.metadata.create_all(conn)
            seed(conn, now)
    finally:
        engine.dispose()


if __name__ == "__main__":
    from . import clock, config

    reset_database(config.db_path(), clock.now())
    print(f"Reset {config.db_path()} to the sample data.")
