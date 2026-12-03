import type { Contact, Deal, Organization, TimelineEntry } from "../api/types";

// Records for tests. Pass only the fields a test is about.

export const TODAY = "2026-11-21";
const STAMPS = { created_at: "2026-10-01T09:00:00", updated_at: "2026-10-01T09:00:00" };

export function anOrganization(fields: Partial<Organization> = {}): Organization {
  return {
    id: 10,
    name: "Acme Corp",
    website: "https://acme.com",
    industry: "Retail",
    notes: null,
    contact_count: 1,
    open_deal_count: 1,
    ...STAMPS,
    ...fields,
  };
}

export function aContact(fields: Partial<Contact> = {}): Contact {
  return {
    id: 1,
    name: "Maria Lopez",
    email: "maria@acme.com",
    phone: "(555) 201-3344",
    job_title: "Buyer",
    organization_id: 10,
    organization_name: "Acme Corp",
    status: "lead",
    ...STAMPS,
    ...fields,
  };
}

export function aDeal(fields: Partial<Deal> = {}): Deal {
  return {
    id: 5,
    name: "Store refit",
    organization_id: 10,
    organization_name: "Acme Corp",
    contact_id: 1,
    contact_name: "Maria Lopez",
    stage: "proposal",
    value_cents: 1_000_000,
    probability: 50,
    probability_by_hand: false,
    expected_cents: 500_000,
    close_date: "2026-12-15",
    late: false,
    position: 0,
    ...STAMPS,
    ...fields,
  };
}

export function aTimelineActivity(fields: Partial<TimelineEntry> = {}): TimelineEntry {
  return {
    kind: "activity",
    id: 100,
    at: "2026-11-20T14:30:00",
    type: "call",
    description: "Talked through the quote",
    follow_up_date: null,
    done: false,
    contact_id: 1,
    deal_id: null,
    from_stage: null,
    to_stage: null,
    contact: { id: 1, name: "Maria Lopez" },
    deal: null,
    organization: { id: 10, name: "Acme Corp" },
    ...fields,
  };
}

export function aStageChange(fields: Partial<TimelineEntry> = {}): TimelineEntry {
  return {
    ...aTimelineActivity(),
    kind: "stage_change",
    id: 200,
    type: null,
    description: null,
    done: null,
    contact_id: null,
    deal_id: 5,
    from_stage: "new",
    to_stage: "proposal",
    deal: { id: 5, name: "Store refit" },
    ...fields,
  };
}
